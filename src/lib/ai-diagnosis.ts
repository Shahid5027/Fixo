import fs from "node:fs";
import path from "node:path";
import { CATEGORY_MAP } from "@/lib/categories";
import { AIDiagnosis, ServiceCategoryId, UploadedMedia } from "@/types/fixo";

interface DiagnosisTemplate {
  keywords: string[];
  category: ServiceCategoryId;
  identifiedProblem: string;
  possibleCauses: string[];
  severity: AIDiagnosis["severity"];
  estimatedCostMinInr: number;
  estimatedCostMaxInr: number;
  estimatedDurationMinutes: number;
  tools: string[];
  materials: Array<{ name: string; cost: number }>;
  precautions: string[];
  procedure: string[];
  confidencePercent: number;
}

const DIAGNOSIS_TEMPLATES: DiagnosisTemplate[] = [
  {
    keywords: ["fan", "ceiling fan", "rotating slowly", "wobbling", "humming", "capacitor", "regulator"],
    category: "electrical-services",
    identifiedProblem: "Ceiling fan rotating slowly with audible motor hum",
    possibleCauses: [
      "Weak or degraded 2.5 µF / 3.15 µF start-run capacitor",
      "Dust and grease buildup on blades and motor housing",
      "Worn ball bearings or loose wall regulator contacts",
    ],
    severity: "MEDIUM",
    estimatedCostMinInr: 250,
    estimatedCostMaxInr: 600,
    estimatedDurationMinutes: 40,
    tools: ["Screwdriver set", "Digital multimeter", "Neon electrical tester", "6-ft step ladder", "Wire stripper"],
    materials: [
      { name: "2.5 µF Fan Capacitor", cost: 85 },
      { name: "PVC Electrical Insulation Tape", cost: 30 },
      { name: "Replacement Mounting Screws", cost: 40 },
    ],
    precautions: [
      "Switch off the room MCB at the distribution board before touching canopy wiring.",
      "Discharge the old capacitor safely across an insulated resistor/screwdriver tip before handling.",
      "Verify ceiling down-rod split pin and shackle nut tightness.",
    ],
    procedure: [
      "Isolate circuit power and verify zero voltage with a tester.",
      "Lower upper canopy and inspect existing capacitor for swelling or burnt leads.",
      "Test capacitor capacitance with multimeter and replace if below rated µF.",
      "Clean blade edges, check regulator output voltages, and restore supply to test RPM.",
    ],
    confidencePercent: 89,
  },
  {
    keywords: ["switch", "socket", "mcb", "trip", "spark", "short circuit", "wire", "light", "bulb", "flicker"],
    category: "electrical-services",
    identifiedProblem: "Wall switchboard / circuit tripping or loose electrical contact",
    possibleCauses: [
      "Loose terminal screws causing arcing and heat buildup",
      "Overloaded 6A/16A socket or damaged internal rocker contact",
      "Moisture ingress or insulation nick behind the gang box",
    ],
    severity: "HIGH",
    estimatedCostMinInr: 300,
    estimatedCostMaxInr: 850,
    estimatedDurationMinutes: 45,
    tools: ["Insulated screwdriver set", "Multimeter", "Voltage tester", "Combination pliers"],
    materials: [
      { name: "Modular 6A/16A Switch or Socket", cost: 180 },
      { name: "1.5 sq mm FR Copper Wire Patch", cost: 90 },
      { name: "Electrical Insulation Tape", cost: 30 },
    ],
    precautions: [
      "Turn off main isolator and lock/tag MCB before opening the faceplate.",
      "Check earthing continuity before energizing high-load 16A sockets.",
    ],
    procedure: [
      "Cut off main supply to the affected circuit and test phase/neutral lines.",
      "Unscrew modular plate and inspect scorched terminals or melted insulation.",
      "Strip clean copper ends, replace damaged switch/socket module, and torque terminals firmly.",
      "Restore MCB and verify load stability with multimeter.",
    ],
    confidencePercent: 84,
  },
  {
    keywords: ["tap", "leak", "pipe", "sink", "drain", "clog", "flush", "toilet", "water", "drip", "plumb"],
    category: "plumbing",
    identifiedProblem: "Leaking faucet / under-sink plumbing joint or blocked drain line",
    possibleCauses: [
      "Worn ceramic disc cartridge or degraded rubber washer",
      "Loosened compression nut or perished PTFE thread seal tape",
      "Grease, hair, or scale accumulation inside the bottle trap",
    ],
    severity: "MEDIUM",
    estimatedCostMinInr: 300,
    estimatedCostMaxInr: 900,
    estimatedDurationMinutes: 50,
    tools: ["Adjustable pipe wrench", "Basin spanner", "Allen key set", "Drain auger / snake"],
    materials: [
      { name: "Ceramic Spindle / Washer Kit", cost: 160 },
      { name: "PTFE Teflon Thread Seal Tape", cost: 35 },
      { name: "Silicone O-Ring Gasket Set", cost: 60 },
    ],
    precautions: [
      "Shut off the angle valve or overhead tank isolation valve before disassembly.",
      "Place a catch bucket under the trap before unscrewing compression couplings.",
    ],
    procedure: [
      "Close water supply valve and relieve residual line pressure.",
      "Disassemble tap cartridge or P-trap assembly and clear debris/mineral scale.",
      "Replace worn spindle/washer, wrap fresh PTFE tape clockwise, and re-torque.",
      "Open supply slowly and inspect joints for 3 minutes under full pressure.",
    ],
    confidencePercent: 86,
  },
  {
    keywords: ["door", "hinge", "wood", "cupboard", "cabinet", "wardrobe", "lock", "drawer", "carpenter", "table"],
    category: "carpentry",
    identifiedProblem: "Misaligned door hinge / damaged cabinet hardware or latch",
    possibleCauses: [
      "Stripped wood screw holes in engineered board / MDF",
      "Fatigued hydraulic soft-close hinge spring",
      "Seasonal moisture swelling causing frame binding",
    ],
    severity: "LOW",
    estimatedCostMinInr: 350,
    estimatedCostMaxInr: 950,
    estimatedDurationMinutes: 50,
    tools: ["Cordless drill driver", "Chisel set", "Measuring tape", "Spirit level", "Screwdriver set"],
    materials: [
      { name: "Heavy-Duty Soft-Close Hinges (Pair)", cost: 280 },
      { name: "Wood Filler & Dowel Plugs", cost: 75 },
      { name: "Stainless Wood Screws", cost: 50 },
    ],
    precautions: [
      "Support heavy door leaf weight with wedges before removing top hinge screws.",
      "Avoid over-torquing screws into particle board.",
    ],
    procedure: [
      "Prop door at correct clearance and remove loose hinge screws.",
      "Plug stripped screw bores with glued hardwood dowels or anchors.",
      "Mount replacement hinges, align reveals using adjustment screws, and test latch catch.",
    ],
    confidencePercent: 85,
  },
  {
    keywords: ["ac", "air conditioner", "cooling", "split ac", "window ac", "ice", "refrigerant", "compressor"],
    category: "ac-repair",
    identifiedProblem: "Split/window AC blowing warm air or dripping indoor condensate",
    possibleCauses: [
      "Clogged indoor evaporator filter and blower coil restricting airflow",
      "Blocked condensate drain pipe causing indoor tray overflow",
      "Low refrigerant pressure or outdoor condenser capacitor fault",
    ],
    severity: "HIGH",
    estimatedCostMinInr: 500,
    estimatedCostMaxInr: 1800,
    estimatedDurationMinutes: 75,
    tools: ["Manifold pressure gauge", "Clamp meter", "Fin comb", "Drain flush pump", "Screwdriver set"],
    materials: [
      { name: "Coil Cleaner Foam Spray", cost: 240 },
      { name: "Condensate Drain Pipe Elbow / Clamp", cost: 80 },
      { name: "45 µF Outdoor Run Capacitor (if faulty)", cost: 320 },
    ],
    precautions: [
      "Disconnect AC stabilizer / power plug before removing indoor fascia.",
      "Protect PCB box with waterproof cover prior to coil rinsing.",
    ],
    procedure: [
      "Inspect indoor air filters, coil frost pattern, and drain outlet flow.",
      "Clean filters and flush condensate line to eliminate water leakage.",
      "Measure compressor suction pressure and run current with clamp meter.",
      "Verify grill delta-T (8–12°C drop) after reassembly.",
    ],
    confidencePercent: 83,
  },
  {
    keywords: ["fridge", "refrigerator", "freezer", "ice box", "not cooling", "thermostat"],
    category: "refrigerator-repair",
    identifiedProblem: "Refrigerator compartment warm while freezer underperforms",
    possibleCauses: [
      "Faulty defrost thermostat/bimetal sensor causing evaporator frost choke",
      "Weak compressor start relay or overload protector",
      "Damaged magnetic door gasket leaking cold air",
    ],
    severity: "HIGH",
    estimatedCostMinInr: 450,
    estimatedCostMaxInr: 1600,
    estimatedDurationMinutes: 65,
    tools: ["Digital multimeter", "Clamp meter", "Nut driver set", "Hair dryer / defrost steamer"],
    materials: [
      { name: "PTC Start Relay & OLP Kit", cost: 280 },
      { name: "Defrost Bimetal Thermostat", cost: 220 },
    ],
    precautions: [
      "Unplug refrigerator from mains and wait 5 minutes before compressor testing.",
      "Keep perishable food insulated while evaporator defrosts.",
    ],
    procedure: [
      "Check condenser fan, evaporator fan, and compressor relay continuity.",
      "Inspect rear evaporator coils for heavy ice blockage.",
      "Replace defective relay or defrost sensor and monitor pull-down temperature.",
    ],
    confidencePercent: 81,
  },
  {
    keywords: ["clean", "stain", "bathroom", "kitchen", "sofa", "deep clean", "mold", "grease", "dirt"],
    category: "cleaning-services",
    identifiedProblem: "Deep grease/limescale buildup requiring targeted sanitization",
    possibleCauses: [
      "Hard-water mineral scaling on tiles, glass, and fixtures",
      "Accumulated cooking oil residue on chimney and backsplash",
    ],
    severity: "LOW",
    estimatedCostMinInr: 500,
    estimatedCostMaxInr: 1800,
    estimatedDurationMinutes: 120,
    tools: ["Microfiber scrub pads", "Handheld steam/pressure scrubber", "Squeegee", "Protective gloves"],
    materials: [
      { name: "Non-acidic Descaler & Degreaser", cost: 220 },
      { name: "Disinfectant Surface Solution", cost: 140 },
    ],
    precautions: [
      "Ensure cross-ventilation before applying degreasing agents.",
      "Spot-test granite or marble surfaces to avoid acid etching.",
    ],
    procedure: [
      "Dry-brush loose dust and pre-treat heavy grease/scale zones for 10 minutes.",
      "Agitate with non-scratch pads, rinse thoroughly, and dry-buff fixtures.",
    ],
    confidencePercent: 82,
  },
  {
    keywords: ["junk", "garbage", "debris", "old furniture", "mattress", "scrap", "clutter", "trash"],
    category: "junk-cleaning",
    identifiedProblem: "Bulky household junk / renovation debris clearance",
    possibleCauses: [
      "Accumulated discarded furniture, cartons, or renovation offcuts",
    ],
    severity: "LOW",
    estimatedCostMinInr: 600,
    estimatedCostMaxInr: 2200,
    estimatedDurationMinutes: 90,
    tools: ["Heavy-duty utility trolley", "Work gloves", "Tie-down straps"],
    materials: [
      { name: "Heavy-Duty Woven Disposal Sacks", cost: 150 },
    ],
    precautions: [
      "Check apartment association service-lift booking rules and timings.",
      "Separate e-waste and recyclables from general dry waste.",
    ],
    procedure: [
      "Sort items into recyclable, e-waste, and general disposal lots.",
      "Dismantle oversized frames safely and haul to authorized BBMP/recycling transfer point.",
    ],
    confidencePercent: 80,
  },
  {
    keywords: ["paint", "wall", "damp", "peeling", "crack", "putty", "primer", "ceiling stain"],
    category: "painting",
    identifiedProblem: "Peeling wall paint and hairline plaster cracks",
    possibleCauses: [
      "Residual dampness or efflorescence beneath topcoat",
      "Inadequate primer bonding on putty layer",
    ],
    severity: "MEDIUM",
    estimatedCostMinInr: 700,
    estimatedCostMaxInr: 2800,
    estimatedDurationMinutes: 150,
    tools: ["Putty knife", "Sanding block (120/220 grit)", "9-inch roller & angled brush", "Drop cloth"],
    materials: [
      { name: "Damp-Proof Wall Primer (1L)", cost: 340 },
      { name: "Acrylic Wall Putty (2 kg)", cost: 180 },
      { name: "Emulsion Touch-up Paint (1L)", cost: 420 },
    ],
    precautions: [
      "Confirm underlying plumbing/exterior seepage is dry before sealing wall.",
      "Mask switchboards and floor skirting with painter's tape.",
    ],
    procedure: [
      "Scrape loose flakes back to sound plaster and sand smooth.",
      "Apply damp-seal primer, fill cracks with two thin coats of putty, sand, and apply two emulsion coats.",
    ],
    confidencePercent: 81,
  },
  {
    keywords: ["pest", "cockroach", "termite", "ant", "bedbug", "mosquito", "rat", "rodent"],
    category: "pest-control",
    identifiedProblem: "Localized household pest infestation requiring barrier treatment",
    possibleCauses: [
      "Warm damp crevices under kitchen sink and utility shaft",
      "Unsealed entry gaps around drain traps and door sweeps",
    ],
    severity: "MEDIUM",
    estimatedCostMinInr: 750,
    estimatedCostMaxInr: 2100,
    estimatedDurationMinutes: 75,
    tools: ["Precision gel applicator", "Low-pressure compression sprayer", "Inspection flashlight"],
    materials: [
      { name: "Odorless Gel Bait & Residual Barrier", cost: 450 },
    ],
    precautions: [
      "Cover exposed utensils and pet bowls before treatment.",
      "Keep treated cabinets closed for 2 hours post-application.",
    ],
    procedure: [
      "Inspect harborages around hinges, drain lines, and appliance motors.",
      "Apply targeted gel baits in dry zones and residual spray along baseboards.",
    ],
    confidencePercent: 84,
  },
  {
    keywords: ["weld", "gate", "grill", "railing", "metal", "iron", "hinge broken", "steel"],
    category: "welding",
    identifiedProblem: "Broken metal gate hinge / cracked iron grill weld joint",
    possibleCauses: [
      "Rust corrosion weakening original tack weld",
      "Gate sag placing shear stress on bottom pivot hinge",
    ],
    severity: "MEDIUM",
    estimatedCostMinInr: 500,
    estimatedCostMaxInr: 1800,
    estimatedDurationMinutes: 75,
    tools: ["Portable inverter arc welder", "Angle grinder", "Auto-darkening helmet", "C-clamps"],
    materials: [
      { name: "MS Welding Electrodes (6013)", cost: 120 },
      { name: "Heavy-Duty MS Bullet Hinge", cost: 180 },
      { name: "Red Oxide Anti-Rust Primer", cost: 110 },
    ],
    precautions: [
      "Clear flammable curtains, cardboard, and fuel lines within 3 meters.",
      "Verify apartment power socket rating (16A) before striking arc.",
    ],
    procedure: [
      "Grind rust and paint down to bare bright steel around joint.",
      "Clamp gate plumb, weld multi-pass bead, grind slag, and coat with anti-rust primer.",
    ],
    confidencePercent: 83,
  },
  {
    keywords: ["wifi", "router", "software", "windows", "mac", "virus", "slow laptop", "os", "network", "driver"],
    category: "software-help",
    identifiedProblem: "OS performance degradation / Wi-Fi configuration or driver error",
    possibleCauses: [
      "Corrupted network/display driver or startup bloatware",
      "Dual-band router channel congestion or DNS misconfiguration",
    ],
    severity: "LOW",
    estimatedCostMinInr: 350,
    estimatedCostMaxInr: 1100,
    estimatedDurationMinutes: 45,
    tools: ["Bootable diagnostics USB", "Ethernet test cable"],
    materials: [],
    precautions: [
      "Back up user documents before OS or driver rollback.",
      "Never share personal banking passwords during remote or on-site debugging.",
    ],
    procedure: [
      "Run startup, disk health, and network latency diagnostics.",
      "Clean conflicting drivers, optimize router channel/DNS, and verify stable throughput.",
    ],
    confidencePercent: 82,
  },
  {
    keywords: ["laptop", "screen", "keyboard", "ssd", "ram", "printer", "battery", "charger", "desktop", "pc"],
    category: "hardware-help",
    identifiedProblem: "Computer hardware component fault or peripheral failure",
    possibleCauses: [
      "Loose eDP display ribbon / faulty RAM seating",
      "Swollen battery pack or failing mechanical HDD",
    ],
    severity: "MEDIUM",
    estimatedCostMinInr: 450,
    estimatedCostMaxInr: 1700,
    estimatedDurationMinutes: 60,
    tools: ["Precision Torx/Phillips kit", "Anti-static wrist strap", "Thermal paste", "Spudger"],
    materials: [
      { name: "High-Conductivity Thermal Paste", cost: 180 },
      { name: "Isopropyl Cleaning Swabs", cost: 60 },
    ],
    precautions: [
      "Disconnect internal battery header before touching motherboard connectors.",
      "Use ESD-safe surface while handling RAM or NVMe drives.",
    ],
    procedure: [
      "Isolate fault via POST beep/LED codes and external monitor check.",
      "Reseat or replace faulty module, clean cooling fan, and run stress test.",
    ],
    confidencePercent: 81,
  },
  {
    keywords: ["nurse", "dressing", "injection", "bp", "wound", "iv", "vitals", "medical", "elder"],
    category: "emergency-nurse",
    identifiedProblem: "Home nursing care — vitals monitoring / sterile wound dressing",
    possibleCauses: [
      "Post-operative dressing change or routine vitals supervision needed at home",
    ],
    severity: "URGENT",
    estimatedCostMinInr: 500,
    estimatedCostMaxInr: 1400,
    estimatedDurationMinutes: 45,
    tools: ["Digital BP monitor", "Pulse oximeter", "Thermometer", "Sterile dressing forceps"],
    materials: [
      { name: "Sterile Gauze, Saline & Micropore Kit", cost: 220 },
    ],
    precautions: [
      "For chest pain, severe bleeding, or breathing distress, call 108 / nearest emergency room immediately.",
      "Follow patient's valid physician prescription for any medication administration.",
    ],
    procedure: [
      "Verify baseline vitals (BP, SpO2, pulse, temperature) and physician orders.",
      "Perform aseptic wound cleaning/dressing and log vitals for family/doctor.",
    ],
    confidencePercent: 85,
  },
  {
    keywords: ["car", "wash", "foam", "interior", "vacuum", "vehicle", "suv", "sedan", "wax"],
    category: "car-washing",
    identifiedProblem: "Doorstep car exterior foam wash & interior detailing",
    possibleCauses: [
      "Road grime, tree sap, and interior dust accumulation",
    ],
    severity: "LOW",
    estimatedCostMinInr: 350,
    estimatedCostMaxInr: 950,
    estimatedDurationMinutes: 55,
    tools: ["Cordless pressure washer", "Wet/dry car vacuum", "Two-bucket wash mitts", "Microfiber towels"],
    materials: [
      { name: "pH-Neutral Snow Foam Shampoo", cost: 120 },
      { name: "Interior UV Protectant & Glass Cleaner", cost: 90 },
    ],
    precautions: [
      "Avoid washing in harsh direct sunlight to prevent water spotting.",
      "Use separate mitts for lower wheel arches and upper paintwork.",
    ],
    procedure: [
      "Pre-rinse wheel wells, apply snow foam dwell, and gently hand-wash panels.",
      "Dry with plush microfiber, vacuum seats/mats, and dress dashboard.",
    ],
    confidencePercent: 87,
  },
];

const FALLBACK_BY_CATEGORY: Record<ServiceCategoryId, DiagnosisTemplate> = Object.fromEntries(
  DIAGNOSIS_TEMPLATES.map((t) => [t.category, t])
) as Record<ServiceCategoryId, DiagnosisTemplate>;

function buildDiagnosisFromTemplate(
  requestId: string,
  template: DiagnosisTemplate,
  engineMode: AIDiagnosis["engineMode"],
  customProblemTitle?: string
): AIDiagnosis {
  return {
    id: `diag-${requestId}`,
    requestId,
    identifiedProblem: customProblemTitle || template.identifiedProblem,
    detectedCategory: template.category,
    possibleCauses: template.possibleCauses,
    severity: template.severity,
    estimatedCostMinInr: template.estimatedCostMinInr,
    estimatedCostMaxInr: template.estimatedCostMaxInr,
    estimatedDurationMinutes: template.estimatedDurationMinutes,
    suggestedTools: template.tools.map((name, idx) => ({
      id: `tool-${requestId}-${idx}`,
      name,
      available: false,
    })),
    suggestedMaterials: template.materials.map((m, idx) => ({
      id: `mat-${requestId}-${idx}`,
      name: m.name,
      estimatedCostInr: m.cost,
      required: true,
    })),
    repairPrecautions: template.precautions,
    suggestedProcedure: template.procedure,
    confidencePercent: template.confidencePercent,
    engineMode,
    disclaimer:
      "AI-assisted preliminary estimate based on uploaded media and description. Final repair scope and price are confirmed by the professional after inspection.",
    createdAt: new Date().toISOString(),
  };
}

/**
 * Deterministic multi-scenario AI diagnosis engine, with optional live Gemini Vision support
 * when GEMINI_API_KEY is configured in environment variables.
 */
export async function runProblemDiagnosis(params: {
  requestId: string;
  description: string;
  preferredCategory?: ServiceCategoryId;
  media: UploadedMedia[];
}): Promise<AIDiagnosis> {
  const { requestId, description, preferredCategory, media } = params;
  const normalized = `${description} ${media.map((m) => m.name).join(" ")}`.toLowerCase();

  // Optional live Gemini API if configured (never required for demo)
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      const live = await tryGeminiDiagnosis({
        apiKey: geminiKey,
        requestId,
        description,
        preferredCategory,
        media,
      });
      if (live) return live;
    } catch (err) {
      console.warn("Gemini diagnosis fallback:", err instanceof Error ? err.message : "unknown error");
    }
  }

  // Score keyword matches across templates
  let bestTemplate: DiagnosisTemplate | null = null;
  let bestScore = 0;

  for (const template of DIAGNOSIS_TEMPLATES) {
    let score = 0;
    for (const kw of template.keywords) {
      if (normalized.includes(kw)) {
        score += kw.includes(" ") ? 3 : 2;
      }
    }
    if (preferredCategory && template.category === preferredCategory) {
      score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestTemplate = template;
    }
  }

  if (!bestTemplate) {
    if (preferredCategory && FALLBACK_BY_CATEGORY[preferredCategory]) {
      bestTemplate = FALLBACK_BY_CATEGORY[preferredCategory];
    } else {
      bestTemplate = DIAGNOSIS_TEMPLATES[0];
    }
  }

  // Slight adjustment if text doesn't strongly match
  const confidenceAdjustment = bestScore === 0 ? -12 : bestScore >= 4 ? 3 : 0;
  const diag = buildDiagnosisFromTemplate(requestId, bestTemplate, "RULE_ENGINE");
  diag.confidencePercent = Math.max(62, Math.min(94, diag.confidencePercent + confidenceAdjustment));

  if (bestScore === 0 && preferredCategory) {
    diag.detectedCategory = preferredCategory;
  }

  return diag;
}

async function loadImageBase64(mediaItem: UploadedMedia): Promise<string | null> {
  try {
    if (mediaItem.storageBackend === "LOCAL_DISK" && mediaItem.storagePath) {
      const safeName = path.basename(mediaItem.storagePath);
      const localPath = path.join(process.cwd(), "data", "uploads", safeName);
      if (fs.existsSync(localPath)) {
        return fs.readFileSync(localPath).toString("base64");
      }
    }
    if (mediaItem.url.startsWith("https://") || mediaItem.url.startsWith("http://")) {
      const resp = await fetch(mediaItem.url);
      if (resp.ok) {
        const arr = await resp.arrayBuffer();
        return Buffer.from(arr).toString("base64");
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function tryGeminiDiagnosis(params: {
  apiKey: string;
  requestId: string;
  description: string;
  preferredCategory?: ServiceCategoryId;
  media: UploadedMedia[];
}): Promise<AIDiagnosis | null> {
  const { apiKey, requestId, description, preferredCategory, media } = params;
  const firstImage = media.find((m) => m.kind === "image");

  const parts: Array<Record<string, unknown>> = [
    {
      text: `You are Fixo's home repair diagnostic assistant in Bengaluru, India.
Analyze the customer's problem description${firstImage ? " and uploaded image" : ""}.
Customer description: "${description}"
Optional selected category hint: "${preferredCategory ?? "none"}"

Return ONLY valid JSON matching this schema:
{
  "identifiedProblem": "short title",
  "detectedCategory": one of ["cleaning-services","plumbing","carpentry","electrical-services","junk-cleaning","software-help","hardware-help","pest-control","emergency-nurse","painting","welding","ac-repair","refrigerator-repair","car-washing"],
  "possibleCauses": ["cause 1", "cause 2"],
  "severity": "LOW" | "MEDIUM" | "HIGH" | "URGENT",
  "estimatedCostMinInr": number,
  "estimatedCostMaxInr": number,
  "estimatedDurationMinutes": number,
  "tools": ["tool 1", "tool 2"],
  "materials": [{"name": "material", "cost": number}],
  "precautions": ["precaution 1"],
  "procedure": ["step 1", "step 2"],
  "confidencePercent": number
}`,
    },
  ];

  if (firstImage) {
    const base64 = await loadImageBase64(firstImage);
    if (base64) {
      parts.push({ inlineData: { mimeType: firstImage.mimeType || "image/jpeg", data: base64 } });
    }
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    }
  );

  if (!res.ok) {
    console.warn(`Gemini API returned HTTP ${res.status}`);
    return null;
  }
  const payload = await res.json();
  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) return null;

  const cleanedJson = String(rawText)
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const parsed = JSON.parse(cleanedJson);
  const rawCategory = String(parsed.detectedCategory || "") as ServiceCategoryId;
  const validCategory: ServiceCategoryId = CATEGORY_MAP[rawCategory]
    ? rawCategory
    : preferredCategory && CATEGORY_MAP[preferredCategory]
      ? preferredCategory
      : "electrical-services";

  const minCost = Math.max(100, Number(parsed.estimatedCostMinInr) || 250);
  const maxCost = Math.max(minCost, Number(parsed.estimatedCostMaxInr) || minCost + 350);

  return {
    id: `diag-${requestId}`,
    requestId,
    identifiedProblem: String(parsed.identifiedProblem || "Reported household issue"),
    detectedCategory: validCategory,
    possibleCauses: Array.isArray(parsed.possibleCauses) ? parsed.possibleCauses.slice(0, 4) : [],
    severity: ["LOW", "MEDIUM", "HIGH", "URGENT"].includes(parsed.severity)
      ? parsed.severity
      : "MEDIUM",
    estimatedCostMinInr: minCost,
    estimatedCostMaxInr: maxCost,
    estimatedDurationMinutes: Math.max(15, Number(parsed.estimatedDurationMinutes) || 45),
    suggestedTools: (Array.isArray(parsed.tools) ? parsed.tools : []).map(
      (name: string, i: number) => ({ id: `tool-${requestId}-${i}`, name: String(name), available: false })
    ),
    suggestedMaterials: (Array.isArray(parsed.materials) ? parsed.materials : []).map(
      (m: { name?: string; cost?: number }, i: number) => ({
        id: `mat-${requestId}-${i}`,
        name: String(m.name || "Standard spare"),
        estimatedCostInr: Number(m.cost) || 100,
        required: true,
      })
    ),
    repairPrecautions: Array.isArray(parsed.precautions) ? parsed.precautions : [],
    suggestedProcedure: Array.isArray(parsed.procedure) ? parsed.procedure : [],
    confidencePercent: Math.max(50, Math.min(95, Number(parsed.confidencePercent) || 82)),
    engineMode: "GEMINI_VISION",
    disclaimer:
      "AI-assisted preliminary estimate from live vision analysis. Final repair scope and price are confirmed by the professional after inspection.",
    createdAt: new Date().toISOString(),
  };
}
