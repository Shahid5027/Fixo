"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Home,
  Mic,
  MicOff,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Send,
  Video,
  Wrench,
} from "lucide-react";
import { getCategoryName } from "@/lib/categories";
import { Consultation, ServiceRequest } from "@/types/fixo";

interface WebRTCConsultationProps {
  request: ServiceRequest;
  role: "customer" | "vendor";
  counterpartyName: string;
  onRefresh: () => Promise<void>;
}

function getIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
  const turnRaw = process.env.NEXT_PUBLIC_TURN_URL?.trim();
  if (turnRaw) {
    const urls = turnRaw
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      servers.push({
        urls,
        username: process.env.NEXT_PUBLIC_TURN_USERNAME?.trim() || undefined,
        credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL?.trim() || undefined,
      });
    }
  }
  return servers;
}

export function WebRTCConsultation({
  request,
  role,
  counterpartyName,
  onRefresh,
}: WebRTCConsultationProps) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const peerInitPromiseRef = useRef<Promise<RTCPeerConnection | null> | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const processedSignalSeqRef = useRef<number>(0);
  const offerSentRef = useRef<boolean>(false);

  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [chatText, setChatText] = useState("");
  const [busy, setBusy] = useState(false);

  const consultation: Consultation | null = request.consultation;
  const callState = consultation?.callState ?? null;
  const isInitiator = consultation?.initiatorRole === role;

  const cleanupPeer = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    peerInitPromiseRef.current = null;
    pendingCandidatesRef.current = [];
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    offerSentRef.current = false;
    processedSignalSeqRef.current = 0;
    setHasRemoteStream(false);
  }, []);

  useEffect(() => {
    return () => {
      cleanupPeer();
    };
  }, [cleanupPeer]);

  const postCallAction = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await fetch(`/api/requests/${request.id}/consultation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      await onRefresh();
      return res;
    },
    [request.id, onRefresh]
  );

  const acquireLocalMediaAndPeer = useCallback(async (): Promise<RTCPeerConnection | null> => {
    if (pcRef.current) return pcRef.current;
    if (peerInitPromiseRef.current) return peerInitPromiseRef.current;

    const initTask = (async (): Promise<RTCPeerConnection | null> => {
      if (typeof RTCPeerConnection === "undefined") {
        const msg = "WebRTC is not supported in this browser.";
        setMediaError(msg);
        await postCallAction({ action: "mark_failed", reason: msg });
        return null;
      }

      let stream: MediaStream | null = null;

      if (!navigator.mediaDevices?.getUserMedia) {
        const isInsecureLan =
          typeof window !== "undefined" && !window.isSecureContext;
        setMediaError(
          isInsecureLan
            ? "Camera & mic require HTTPS on LAN IPs. Run `npm run dev:https` and open https://<LAN-IP>:3000 (or use http://localhost:3000). Joined in receive-only + chat mode."
            : "Camera/mic API unavailable in this browser. Joined in receive-only + chat mode."
        );
        setCamOn(false);
        setMicOn(false);
      } else {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true,
          });
          setMediaError(null);
        } catch (err) {
          // Fallback to audio-only if camera hardware is missing/busy
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: true,
            });
            setCamOn(false);
            setMediaError("Camera unavailable — connected with microphone audio only.");
          } catch {
            const msg =
              err instanceof Error && err.name === "NotAllowedError"
                ? "Camera/microphone permission denied — joined in receive-only + chat mode. Allow browser permission to share video/audio."
                : "No camera/microphone detected — joined in receive-only + chat mode.";
            setMediaError(msg);
            setCamOn(false);
            setMicOn(false);
          }
        }
      }

      const pc = new RTCPeerConnection({
        iceServers: getIceServers(),
        iceCandidatePoolSize: 4,
      });

      if (stream) {
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        for (const track of stream.getTracks()) {
          pc.addTrack(track, stream);
        }
      } else {
        // Ensure SDP offer/answer still negotiates remote media cleanly in receive-only mode
        pc.addTransceiver("video", { direction: "recvonly" });
        pc.addTransceiver("audio", { direction: "recvonly" });
      }

      pc.ontrack = (event) => {
        if (!remoteVideoRef.current) return;
        const remoteStream =
          event.streams?.[0] ??
          (() => {
            const existing = remoteVideoRef.current?.srcObject;
            if (existing instanceof MediaStream) {
              existing.addTrack(event.track);
              return existing;
            }
            return new MediaStream([event.track]);
          })();
        remoteVideoRef.current.srcObject = remoteStream;
        setHasRemoteStream(true);
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void postCallAction({
            action: "signal",
            type: "ice-candidate",
            payload: event.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          void postCallAction({ action: "mark_connected" });
        } else if (pc.connectionState === "failed") {
          setMediaError(
            "WebRTC peer connection failed across this network. Configure NEXT_PUBLIC_TURN_URL for restrictive NAT/firewall traversal."
          );
          void postCallAction({
            action: "mark_failed",
            reason: "ICE connection failed (TURN server may be required)",
          });
        }
      };

      pcRef.current = pc;
      return pc;
    })();

    peerInitPromiseRef.current = initTask;
    try {
      return await initTask;
    } finally {
      peerInitPromiseRef.current = null;
    }
  }, [postCallAction]);

  // Drive WebRTC handshake when call enters CONNECTING / CONNECTED
  useEffect(() => {
    if (!consultation) return;

    if (
      ["ENDED", "REJECTED", "MISSED", "FAILED"].includes(consultation.callState)
    ) {
      if (pcRef.current) cleanupPeer();
      return;
    }

    if (
      consultation.callState !== "CONNECTING" &&
      consultation.callState !== "CONNECTED" &&
      consultation.callState !== "ACCEPTED"
    ) {
      return;
    }

    let cancelled = false;

    async function syncSignaling() {
      const pc = await acquireLocalMediaAndPeer();
      if (!pc || cancelled) return;

      // Initiator sends SDP Offer once call is accepted/connecting
      if (isInitiator && !offerSentRef.current) {
        offerSentRef.current = true;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await postCallAction({
          action: "signal",
          type: "offer",
          payload: offer,
        });
      }

      // Process incoming signals from counterparty in sequence order
      const incoming = (consultation?.signals ?? []).filter(
        (s) => s.senderRole !== role && s.seq > processedSignalSeqRef.current
      );

      for (const sig of incoming) {
        processedSignalSeqRef.current = Math.max(
          processedSignalSeqRef.current,
          sig.seq
        );
        try {
          if (sig.type === "offer") {
            await pc.setRemoteDescription(
              new RTCSessionDescription(sig.payload as RTCSessionDescriptionInit)
            );
            for (const cand of pendingCandidatesRef.current) {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            }
            pendingCandidatesRef.current = [];
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await postCallAction({
              action: "signal",
              type: "answer",
              payload: answer,
            });
          } else if (sig.type === "answer") {
            if (!pc.currentRemoteDescription) {
              await pc.setRemoteDescription(
                new RTCSessionDescription(sig.payload as RTCSessionDescriptionInit)
              );
              for (const cand of pendingCandidatesRef.current) {
                await pc.addIceCandidate(new RTCIceCandidate(cand));
              }
              pendingCandidatesRef.current = [];
            }
          } else if (sig.type === "ice-candidate") {
            const cand = sig.payload as RTCIceCandidateInit;
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            } else {
              pendingCandidatesRef.current.push(cand);
            }
          }
        } catch {
          // Ignore stale/duplicate ICE candidates
        }
      }
    }

    void syncSignaling();
    return () => {
      cancelled = true;
    };
  }, [
    consultation,
    isInitiator,
    role,
    acquireLocalMediaAndPeer,
    postCallAction,
    cleanupPeer,
  ]);

  // Fast signaling poll while negotiating WebRTC
  useEffect(() => {
    if (
      !callState ||
      !["RINGING", "ACCEPTED", "CONNECTING"].includes(callState)
    ) {
      return;
    }
    const timer = setInterval(() => {
      void onRefresh();
    }, 1000);
    return () => clearInterval(timer);
  }, [callState, onRefresh]);

  // Call duration timer while connected
  useEffect(() => {
    if (callState !== "CONNECTED") {
      return;
    }
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [callState]);

  function toggleCam() {
    const next = !camOn;
    setCamOn(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
  }

  function toggleMic() {
    const next = !micOn;
    setMicOn(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
  }

  async function handleStartCall() {
    setBusy(true);
    setElapsedSeconds(0);
    try {
      await postCallAction({ action: "initiate" });
    } finally {
      setBusy(false);
    }
  }

  async function handleAcceptIncoming() {
    setBusy(true);
    setElapsedSeconds(0);
    try {
      await postCallAction({ action: "accept_call" });
    } finally {
      setBusy(false);
    }
  }

  async function handleRejectIncoming() {
    setBusy(true);
    try {
      await postCallAction({ action: "reject_call", reason: "Declined by recipient" });
    } finally {
      setBusy(false);
    }
  }

  async function handleEndCall(outcome?: "REMOTE_ASSIST" | "HOME_VISIT") {
    setBusy(true);
    try {
      cleanupPeer();
      await postCallAction({
        action: "end_call",
        outcome,
        durationSeconds: elapsedSeconds,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatText.trim()) return;
    setBusy(true);
    try {
      await postCallAction({ action: "message", text: chatText.trim() });
      setChatText("");
    } finally {
      setBusy(false);
    }
  }

  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const secs = String(elapsedSeconds % 60).padStart(2, "0");

  const incomingRinging = callState === "RINGING" && !isInitiator;
  const outgoingRinging = callState === "RINGING" && isInitiator;
  const activeCall =
    callState === "ACCEPTED" ||
    callState === "CONNECTING" ||
    callState === "CONNECTED";

  return (
    <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-950 px-4 py-3 text-white">
        <div className="flex items-center gap-2.5">
          <Video className="h-4 w-4 text-orange-500" />
          <div>
            <p className="text-sm font-semibold">
              Free WebRTC Video Consultation · {counterpartyName}
            </p>
            <p className="text-[11px] text-zinc-400">
              State: {callState || "READY"} · {getCategoryName(request.category)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded bg-zinc-800 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums">
            {mins}:{secs}
          </span>
          {(!callState ||
            ["ENDED", "REJECTED", "MISSED", "FAILED"].includes(callState)) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartCall()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              Start Video Call
            </button>
          )}
        </div>
      </div>

      {/* Incoming Call Banner */}
      {incomingRinging && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-200 bg-emerald-50 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <PhoneIncoming className="h-5 w-5 text-emerald-700 animate-pulse" />
            <div>
              <p className="text-sm font-bold text-emerald-950">
                Incoming video consultation from {counterpartyName}
              </p>
              <p className="text-xs text-emerald-800">
                Accept to connect camera and microphone via WebRTC.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAcceptIncoming()}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              Accept Call
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRejectIncoming()}
              className="rounded-lg border border-rose-300 bg-white px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* Outgoing Ringing Banner */}
      {outgoingRinging && (
        <div className="flex items-center justify-between gap-3 border-b border-orange-200 bg-orange-50 px-4 py-3">
          <p className="text-xs font-semibold text-orange-950">
            Ringing {counterpartyName}... Waiting for them to accept.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEndCall()}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Cancel Call
          </button>
        </div>
      )}

      {mediaError && (
        <div className="flex items-start gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{mediaError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3">
        {/* WebRTC Video Stage */}
        <div className="lg:col-span-2 bg-zinc-950 p-4 flex flex-col justify-between">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Remote Video */}
            <div className="relative aspect-video rounded-lg border border-zinc-800 bg-zinc-900 overflow-hidden flex items-center justify-center">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className={`h-full w-full object-cover ${hasRemoteStream ? "block" : "hidden"}`}
              />
              {!hasRemoteStream && (
                <div className="p-4 text-center">
                  <Video className="mx-auto h-7 w-7 text-zinc-600" />
                  <p className="mt-2 text-xs font-medium text-zinc-400">
                    {activeCall
                      ? `Connecting to ${counterpartyName}...`
                      : `Remote Video (${counterpartyName})`}
                  </p>
                </div>
              )}
              <span className="absolute bottom-2 left-2 rounded bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                {counterpartyName}
              </span>
            </div>

            {/* Local Preview */}
            <div className="relative aspect-video rounded-lg border border-zinc-800 bg-zinc-900 overflow-hidden flex items-center justify-center">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`h-full w-full object-cover ${activeCall && camOn ? "block" : "hidden"}`}
              />
              {(!activeCall || !camOn) && (
                <div className="p-4 text-center">
                  <CameraOff className="mx-auto h-6 w-6 text-zinc-600" />
                  <p className="mt-2 text-xs text-zinc-400">
                    {activeCall ? "Camera Off" : "Local Preview Idle"}
                  </p>
                </div>
              )}
              <span className="absolute bottom-2 left-2 rounded bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                You ({role})
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!activeCall}
                onClick={toggleCam}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-40 ${
                  camOn
                    ? "bg-zinc-800 text-white hover:bg-zinc-700"
                    : "bg-rose-600 text-white"
                }`}
              >
                {camOn ? <Camera className="h-3.5 w-3.5" /> : <CameraOff className="h-3.5 w-3.5" />}
                {camOn ? "Camera On" : "Camera Off"}
              </button>
              <button
                type="button"
                disabled={!activeCall}
                onClick={toggleMic}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-40 ${
                  micOn
                    ? "bg-zinc-800 text-white hover:bg-zinc-700"
                    : "bg-rose-600 text-white"
                }`}
              >
                {micOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                {micOn ? "Mic On" : "Muted"}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeCall && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleEndCall()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                  End Call
                </button>
              )}
              {role === "customer" && !request.homeVisitRequested && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleEndCall("REMOTE_ASSIST")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-700"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    Remote Assist
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleEndCall("HOME_VISIT")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    <Home className="h-3.5 w-3.5" />
                    Request Home Visit
                  </button>
                </>
              )}
            </div>
          </div>

          <p className="mt-2.5 text-[10px] text-zinc-500">
            WebRTC peer-to-peer signaling uses STUN (`stun.l.google.com`). Across strict corporate NATs/firewalls, configure `NEXT_PUBLIC_TURN_URL` for TURN relay support.
          </p>
        </div>

        {/* Consultation Text Chat */}
        <div className="flex flex-col border-t lg:border-t-0 lg:border-l border-zinc-200 bg-white">
          <div className="border-b border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-semibold text-zinc-900">
            Consultation Chat
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-60 min-h-44">
            {(consultation?.messages ?? []).length === 0 ? (
              <p className="text-center text-xs text-zinc-400 py-6">
                Messages exchanged here sync in real time with {counterpartyName}.
              </p>
            ) : (
              (consultation?.messages ?? []).map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-lg px-2.5 py-1.5 text-xs ${
                    msg.senderRole === "system"
                      ? "bg-zinc-100 text-zinc-600 text-[11px]"
                      : msg.senderRole === role
                        ? "bg-zinc-950 text-white ml-6"
                        : "bg-orange-50 text-zinc-900 border border-orange-100 mr-6"
                  }`}
                >
                  <p className="text-[10px] font-semibold opacity-75">
                    {msg.senderName}
                  </p>
                  <p className="mt-0.5">{msg.text}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleSendChat} className="border-t border-zinc-200 p-2.5 flex gap-2">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Write a message..."
              className="flex-1 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs focus:border-zinc-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !chatText.trim()}
              className="rounded-lg bg-zinc-950 px-3 py-1.5 text-white hover:bg-zinc-800 disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
