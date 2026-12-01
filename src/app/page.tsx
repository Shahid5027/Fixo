import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  MapPin,
  Scale,
  ShieldCheck,
  Timer,
  Video,
  Wrench,
} from "lucide-react";
import { CategoryIcon } from "@/components/category-icon";
import { FixoLogo } from "@/components/fixo-logo";
import { SERVICE_CATEGORIES } from "@/lib/categories";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-950">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/">
            <FixoLogo subtitle="SERVICE MARKETPLACE" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600">
            <a href="#workflow" className="hover:text-zinc-950 transition">
              Workflow
            </a>
            <a href="#services" className="hover:text-zinc-950 transition">
              Services
            </a>
            <a href="#dispatch" className="hover:text-zinc-950 transition">
              Priority Dispatch
            </a>
            <Link href="/admin" className="hover:text-zinc-950 transition">
              Admin
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-zinc-800 hover:bg-zinc-50 transition"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-zinc-800 transition"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="border-b border-zinc-200 bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <div className="inline-flex w-fit items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-semibold text-zinc-700">
              <MapPin className="h-3.5 w-3.5 text-orange-600" />
              Precision Local Dispatch · AI Diagnosis · Real-Time WebRTC
            </div>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-zinc-950 sm:text-5xl sm:leading-[1.1]">
              Your Problem. Our People. Fixed.
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-600 sm:text-lg">
              Upload photos or video of an issue. Fixo diagnoses likely causes,
              estimates repair cost, notifies nearby verified specialists, and
              assigns acceptance priority sequentially by distance.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/customer"
                className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-5 py-3 text-sm font-semibold text-white hover:bg-orange-700 transition"
              >
                <Camera className="h-4 w-4" />
                Report a Problem
              </Link>
              <Link
                href="/vendor"
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-semibold text-zinc-900 hover:bg-zinc-50 transition"
              >
                <Wrench className="h-4 w-4" />
                Vendor Workbench
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-semibold text-zinc-600 hover:text-zinc-950"
              >
                Create Account
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Dispatch Architecture Summary Panel */}
          <div id="dispatch" className="lg:col-span-5">
            <div className="rounded-xl border border-zinc-200 bg-[#FAFAFA] p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Hybrid Dispatch Protocol
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-zinc-950">
                    Simultaneous Alert + 5s Proximity Priority
                  </p>
                </div>
                <Timer className="h-5 w-5 text-orange-600" />
              </div>

              <div className="space-y-2 text-xs">
                <div className="rounded-lg border border-zinc-200 bg-white p-3">
                  <p className="font-semibold text-zinc-950">
                    1. Category &amp; Eligibility Filtering
                  </p>
                  <p className="mt-0.5 text-zinc-600">
                    Matches only approved, online specialists with open job capacity in the required trade.
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-200 bg-white p-3">
                  <p className="font-semibold text-zinc-950">
                    2. Simultaneous Broadcast + 5s Exclusive Window
                  </p>
                  <p className="mt-0.5 text-zinc-600">
                    All eligible pros receive the alert at once, while the closest pro gets the first 5-second acceptance window.
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-200 bg-white p-3">
                  <p className="font-semibold text-zinc-950">
                    3. Atomic Assignment &amp; Open Pool Fallback
                  </p>
                  <p className="mt-0.5 text-zinc-600">
                    Server-side locking prevents duplicate claims; if all 5s windows elapse, the request stays open for eligible pros.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* End-to-End Workflow */}
      <section id="workflow" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
            Platform Workflow
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
            Built for transparent local repair execution
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "01",
              icon: Camera,
              title: "Media & GPS Capture",
              desc: "Upload photos or videos up to 10 MB per file and pin your exact location on OpenStreetMap.",
            },
            {
              step: "02",
              icon: Cpu,
              title: "AI Triage & Cost Range",
              desc: "Receive probable root causes, severity, estimated repair cost, and an editable service category.",
            },
            {
              step: "03",
              icon: Video,
              title: "Free WebRTC Video Call",
              desc: "Connect camera and microphone directly with your assigned specialist before scheduling a visit.",
            },
            {
              step: "04",
              icon: Scale,
              title: "Itemized Quote Negotiation",
              desc: "Review labour and material charges, send counter-offers, and approve the final price before work begins.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-zinc-200 bg-white p-5"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-900">
                  <item.icon className="h-4 w-4" />
                </div>
                <span className="font-mono text-xs font-semibold text-zinc-400">
                  {item.step}
                </span>
              </div>
              <h3 className="mt-4 text-sm font-bold text-zinc-950">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Services */}
      <section id="services" className="border-y border-zinc-200 bg-white py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
                Service Categories
              </p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
                14 specialized home &amp; technical trades
              </h2>
            </div>
            <Link
              href="/customer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-950 hover:text-orange-600"
            >
              Report a Problem
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICE_CATEGORIES.map((cat) => (
              <Link
                key={cat.id}
                href={`/customer?category=${cat.id}`}
                className="group rounded-xl border border-zinc-200 bg-[#FAFAFA] p-4 transition hover:border-zinc-950 hover:bg-white"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-900 group-hover:border-orange-200 group-hover:bg-orange-50 group-hover:text-orange-700">
                    <CategoryIcon categoryId={cat.id} className="h-4 w-4" />
                  </div>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {cat.typicalPriceRange}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-bold text-zinc-950">{cat.name}</h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                  {cat.shortDesc}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Trust & Controls */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-zinc-200 bg-white p-6">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <h3 className="mt-3 text-sm font-bold text-zinc-950">
              Verified Access &amp; Privacy
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
              Customer contact numbers and exact street addresses stay hidden from unaccepted vendors until a job is formally assigned.
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-6">
            <CheckCircle2 className="h-5 w-5 text-zinc-950" />
            <h3 className="mt-3 text-sm font-bold text-zinc-950">
              Full Cancellation Controls
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
              Customers can cancel requests across active stages with confirmation, and vendors can release assignments with immediate re-allocation.
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-6">
            <Wrench className="h-5 w-5 text-orange-600" />
            <h3 className="mt-3 text-sm font-bold text-zinc-950">
              AI Repair Assistant
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
              Assigned technicians receive an editable checklist of recommended tools, spares, safety precautions, and diagnostic procedures.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <FixoLogo size="sm" />
            <span>Your Problem. Our People. Fixed.</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium text-zinc-600">
            <Link href="/login" className="hover:text-zinc-950">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-zinc-950">
              Register
            </Link>
            <Link href="/customer" className="hover:text-zinc-950">
              Customer App
            </Link>
            <Link href="/vendor" className="hover:text-zinc-950">
              Vendor Workbench
            </Link>
            <Link href="/admin" className="hover:text-zinc-950">
              Admin Console
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
