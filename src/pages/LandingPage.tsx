import { useState, type CSSProperties, type MouseEvent } from "react";
import {
  ArrowRight,
  Award,
  BarChart2,
  Briefcase,
  CheckCircle2,
  Code2,
  FileSpreadsheet,
  Layers,
  Lock,
  Mic,
  Shield,
  Sparkles,
  Terminal,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link, useNavigate } from "react-router-dom";

const recruitmentCapabilities = [
  {
    icon: Code2,
    badge: "Coding Assessments",
    title: "Corporate Java & Algorithm Studio",
    description:
      "Evaluate engineering hires on a LeetCode-style Monaco workspace with real Java sandbox execution, hidden test-case grading, and automated partial scoring.",
  },
  {
    icon: Mic,
    badge: "Saru AI Interviews",
    title: "Automated Technical & HR Interviews",
    description:
      "Conduct structured voice interviews led by Saru with natural speech generation, live transcription, semantic rubric grading, and candidate comparison.",
  },
  {
    icon: Layers,
    badge: "Pre-Exam Lobby",
    title: "Set-Wise Distribution & Proctoring",
    description:
      "Manage large campus & lateral hiring drives with equitable Set A/B/C/D lobby allocation, live telemetry monitoring, and instant session controls.",
  },
  {
    icon: FileSpreadsheet,
    badge: "Enterprise Ops",
    title: "Bulk Onboarding & Hiring Scorecards",
    description:
      "Import candidate rosters via Excel or registration ID, calibrate scores objectively, and export audit-ready PDF, CSV, and Excel hiring reports.",
  },
];

const assessmentFormats = [
  {
    icon: CheckCircle2,
    tag: "Auto-Evaluated",
    title: "Aptitude & Technical MCQ",
    desc: "Timed single-choice assessments for quantitative, logical reasoning, and domain screening.",
    accent: "text-blue-600 bg-blue-50 border-blue-100",
  },
  {
    icon: Layers,
    tag: "Multi-Option",
    title: "Advanced Concept MSQ",
    desc: "Multi-select technical items with strict or partial credit for deep architecture verification.",
    accent: "text-indigo-600 bg-indigo-50 border-indigo-100",
  },
  {
    icon: Sparkles,
    tag: "String Match",
    title: "Fill in the Blanks",
    desc: "Targeted syntax, SQL query, and command recall checks with normalized pattern matching.",
    accent: "text-emerald-600 bg-emerald-50 border-emerald-100",
  },
  {
    icon: Terminal,
    tag: "Numeric Range",
    title: "Numerical & Analytical",
    desc: "Exact integer and floating-point complexity or quantitative estimation questions.",
    accent: "text-cyan-600 bg-cyan-50 border-cyan-100",
  },
  {
    icon: BarChart2,
    tag: "Rubric Graded",
    title: "Descriptive Design Responses",
    desc: "Structured system design and open-ended engineering justification prompts.",
    accent: "text-amber-600 bg-amber-50 border-amber-100",
  },
  {
    icon: Layers,
    tag: "Panel Share",
    title: "Set-Wise NotePad Code Sharing",
    desc: "Controlled in-panel Set A/B/C/D NotePad Code distribution with automated timer, notepad coding, and backend compiler evaluation.",
    accent: "text-purple-600 bg-purple-50 border-purple-100",
  },
  {
    icon: Code2,
    tag: "Sandboxed Java",
    title: "Coding Exam Platform",
    desc: "Isolated online Java compilation, hidden test verification, execution timing, and anti-cheat locks.",
    accent: "text-emerald-700 bg-emerald-50 border-emerald-200",
  },
  {
    icon: Mic,
    tag: "Saru Voice AI",
    title: "Saru AI Technical & HR Interview",
    desc: "Conversational interviewer powered by Saru with multi-axis scoring and downloadable PDF hiring reports.",
    accent: "text-indigo-700 bg-indigo-50 border-indigo-200",
  },
];

const useTilt3D = (maxX = 14, maxY = 16, scale = 1.03) => {
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, hovered: false });

  const onMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rotateX: Number((-py * maxX).toFixed(2)),
      rotateY: Number((px * maxY).toFixed(2)),
      hovered: true,
    });
  };

  const onMouseLeave = () => {
    setTilt({ rotateX: 0, rotateY: 0, hovered: false });
  };

  const style: CSSProperties = {
    transform: tilt.hovered
      ? `perspective(750px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) scale3d(${scale}, ${scale}, ${scale})`
      : "perspective(750px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)",
    transformStyle: "preserve-3d",
    transition: tilt.hovered
      ? "transform 90ms ease-out, box-shadow 200ms ease, border-color 200ms ease"
      : "transform 420ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 300ms ease, border-color 300ms ease",
  };

  return { hovered: tilt.hovered, onMouseMove, onMouseLeave, style };
};

const LandingPage = () => {
  const navigate = useNavigate();
  const leftBox3D = useTilt3D(16, 18, 1.03);
  const rightBox3D = useTilt3D(14, 14, 1.025);
  const heroCard3D = useTilt3D(12, 14, 1.02);
  const [hoveredInnerBox, setHoveredInnerBox] = useState<string | null>(null);

  const getInnerBoxStyle = (id: string, baseZ = 18): CSSProperties => {
    const isSelfHovered = hoveredInnerBox === id;
    const zDepth = isSelfHovered ? baseZ + 22 : heroCard3D.hovered ? baseZ : 0;
    return {
      transform: `translateZ(${zDepth}px) ${isSelfHovered ? "scale3d(1.025, 1.025, 1)" : "scale3d(1, 1, 1)"}`,
      transformStyle: "preserve-3d",
      transition: "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 260ms ease, border-color 220ms ease",
    };
  };

  const pipelineStages = [
    {
      id: "round-01",
      step: "01",
      stepClass: "bg-blue-100 text-blue-700",
      title: "Aptitude & Core Concepts Screening",
      subtitle: "MCQ, MSQ & Numerical • Auto-scored",
      badge: "Active",
      badgeClass: "text-emerald-700 bg-emerald-50 border-emerald-200",
    },
    {
      id: "round-02",
      step: "02",
      stepClass: "bg-emerald-100 text-emerald-700",
      title: "Coding Assessment Platform (Java)",
      subtitle: "Monaco IDE + Hidden Test Case Scoring",
      badge: "Sandboxed",
      badgeClass: "text-blue-700 bg-blue-50 border-blue-200",
    },
    {
      id: "round-03",
      step: "03",
      stepClass: "bg-indigo-100 text-indigo-700",
      title: "Saru AI Voice Technical & HR Interview",
      subtitle: "Spoken Q&A with Saru, 5-Axis Rubric & PDF",
      badge: "Saru AI",
      badgeClass: "text-indigo-700 bg-indigo-50 border-indigo-200",
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans antialiased overflow-x-hidden">
      {/* ================= TOP NAVBAR ================= */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur sticky top-0 z-50">
        <div className="h-1 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-500" />
        <nav className="max-w-7xl mx-auto flex items-center justify-between px-6 py-2 gap-3">
          {/* Interactive 3D Hover Box (Left Side of Header) */}
          <div
            onClick={() => navigate("/")}
            onMouseMove={leftBox3D.onMouseMove}
            onMouseLeave={leftBox3D.onMouseLeave}
            style={leftBox3D.style}
            className="flex items-center gap-2.5 cursor-pointer rounded-xl border border-slate-200/90 bg-gradient-to-br from-white via-slate-50/90 to-indigo-50/50 px-2.5 py-1.5 shadow-xs hover:border-indigo-300 hover:shadow-lg hover:shadow-indigo-500/15 select-none shrink-0"
          >
            <div
              className="relative flex items-center justify-center shrink-0"
              style={{ transform: leftBox3D.hovered ? "translateZ(22px)" : "translateZ(0px)", transition: "transform 220ms ease" }}
            >
              <img src="/logo.png" alt="SecureExam Pro Logo" className="h-11 w-11 object-contain drop-shadow-xs" />
            </div>
            <div className="flex flex-col text-left" style={{ transformStyle: "preserve-3d" }}>
              <span
                className="text-base font-black tracking-tight text-slate-900 leading-none whitespace-nowrap"
                style={{ transform: leftBox3D.hovered ? "translateZ(14px)" : "translateZ(0px)", transition: "transform 220ms ease" }}
              >
                SecureExam Pro
              </span>
              <span
                className="font-mono text-[10px] text-slate-500 tracking-tight font-semibold mt-1 whitespace-nowrap"
                style={{ transform: leftBox3D.hovered ? "translateZ(10px)" : "translateZ(0px)", transition: "transform 220ms ease" }}
              >
                <span className="text-blue-600">~/hiring-engine</span> · java_sandbox
              </span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50/90 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
            <a
              href="#pipeline"
              className="rounded-md px-2 py-1 hover:bg-white hover:text-blue-600 hover:shadow-xs transition-all"
            >
              <span className="text-blue-500 mr-1">01.</span>pipeline()
            </a>
            <span className="text-slate-300">/</span>
            <a
              href="#formats"
              className="rounded-md px-2 py-1 hover:bg-white hover:text-blue-600 hover:shadow-xs transition-all"
            >
              <span className="text-emerald-600 mr-1">02.</span>assessments()
            </a>
            <span className="text-slate-300">/</span>
            <a
              href="#capabilities"
              className="rounded-md px-2 py-1 hover:bg-white hover:text-blue-600 hover:shadow-xs transition-all"
            >
              <span className="text-indigo-500 mr-1">03.</span>sandbox()
            </a>
          </div>

          {/* Interactive 3D Hover Box (Right Side of Header) */}
          <div
            onMouseMove={rightBox3D.onMouseMove}
            onMouseLeave={rightBox3D.onMouseLeave}
            style={rightBox3D.style}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-gradient-to-br from-white via-slate-50/90 to-blue-50/50 p-1 shadow-xs hover:border-blue-300 hover:shadow-lg hover:shadow-blue-500/15 shrink-0"
          >
            {/* Highlighted Saru AI Bot Header Pill */}
            <div
              style={{ transform: rightBox3D.hovered ? "translateZ(16px)" : "translateZ(0px)", transition: "transform 220ms ease" }}
              className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-2.5 py-1 font-mono text-[10.5px] font-bold text-white shadow-sm shadow-indigo-500/25 ring-1 ring-indigo-400/40"
              title="Powered by Saru — AI Technical & HR Voice Interviewer"
            >
              <Sparkles className="h-3 w-3 text-amber-300 animate-pulse shrink-0" />
              <span>AI Bot:</span>
              <span className="rounded bg-white/20 px-1 py-0 text-[10px] font-black tracking-wide text-white">
                SARU
              </span>
            </div>

            <div
              style={{ transform: rightBox3D.hovered ? "translateZ(12px)" : "translateZ(0px)", transition: "transform 220ms ease" }}
              className="hidden xl:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-900 px-2 py-1 font-mono text-[10.5px] font-semibold text-slate-200"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-400">env:</span>
              <span className="text-emerald-400">JDK_SANDBOX</span>
            </div>

            <div
              style={{ transform: rightBox3D.hovered ? "translateZ(18px)" : "translateZ(0px)", transition: "transform 220ms ease" }}
            >
              <Button
                className="bg-blue-600 hover:bg-blue-700 text-white shadow-xs font-mono font-bold text-[11px] h-8 px-3 rounded-lg gap-1.5 transition-all"
                onClick={() => navigate("/login")}
              >
                <Terminal className="h-3 w-3" />
                Candidate Portal
                <ArrowRight className="h-3 w-3" />
              </Button>
            </div>
          </div>
        </nav>
      </header>

      {/* ================= HERO SECTION ================= */}
      <section className="relative py-16 md:py-24 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:24px_24px] bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid gap-12 lg:grid-cols-12 items-center">
            {/* Left Executive Copy */}
            <div className="lg:col-span-7 space-y-6 text-left">
              <div className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 shadow-xs px-3.5 py-1 font-mono text-[11px] text-slate-700 font-bold tracking-wide">
                <Terminal className="h-3.5 w-3.5 text-blue-600" />
                <span className="text-blue-600">INDUSTRY_RECRUITMENT</span>
                <span className="text-slate-300">|</span>
                <span className="inline-flex items-center gap-1 text-indigo-700 font-black">
                  <Sparkles className="h-3 w-3 text-indigo-600" /> SARU_AI
                </span>
              </div>

              <h1 className="text-4xl md:text-5xl font-black leading-[1.12] tracking-tight text-slate-900">
                Screen, Compile &amp; Hire
                <br />
                <span className="text-blue-600">Job-Ready Engineering Talent.</span>
              </h1>

              <p className="max-w-xl text-base text-slate-600 leading-relaxed">
                Unify corporate technical screening, sandboxed Java coding evaluations, structured{" "}
                <span className="font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200/80">
                  Saru AI
                </span>{" "}
                Voice &amp; HR interviews, and live proctoring inside a single audit-ready recruitment platform.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Button
                  size="lg"
                  className="bg-blue-600 hover:bg-blue-700 text-white px-7 h-11 text-sm font-bold shadow-md shadow-blue-600/15 rounded-xl gap-2"
                  onClick={() => navigate("/login")}
                >
                  Enter Candidate Assessment Portal <ArrowRight className="h-4 w-4" />
                </Button>

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 font-semibold">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Technical Screening
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-blue-600" /> Live Java IDE
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-indigo-600" /> Saru AI Interviews
                  </span>
                </div>
              </div>
            </div>

            {/* Right Clean Corporate Recruitment Pipeline Showcase Card (Layered 3D) */}
            <div className="lg:col-span-5" style={{ perspective: "1100px" }}>
              <div
                onMouseMove={heroCard3D.onMouseMove}
                onMouseLeave={() => {
                  heroCard3D.onMouseLeave();
                  setHoveredInnerBox(null);
                }}
                style={heroCard3D.style}
                className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xl shadow-slate-200/60 hover:border-indigo-300/80 hover:shadow-2xl hover:shadow-indigo-500/20 space-y-4 text-left"
              >
                <div
                  onMouseEnter={() => setHoveredInnerBox("header-row")}
                  onMouseLeave={() => setHoveredInnerBox(null)}
                  style={getInnerBoxStyle("header-row", 14)}
                  className="flex items-center justify-between border-b border-slate-100 pb-3.5"
                >
                  <div className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-blue-600" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                      Campus &amp; Lateral Hiring Drive
                    </span>
                  </div>
                  <span className="text-[10px] bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full text-emerald-700 font-bold">
                    PROCTORED PIPELINE
                  </span>
                </div>

                {/* 3 Structured Hiring Rounds with Individual 3D Pop Depth */}
                <div className="space-y-2.5" style={{ transformStyle: "preserve-3d" }}>
                  {pipelineStages.map((stage) => (
                    <div
                      key={stage.id}
                      onMouseEnter={() => setHoveredInnerBox(stage.id)}
                      onMouseLeave={() => setHoveredInnerBox(null)}
                      style={getInnerBoxStyle(stage.id, 22)}
                      className={`p-3.5 rounded-xl bg-slate-50/95 border flex items-center justify-between gap-3 cursor-default ${
                        hoveredInnerBox === stage.id
                          ? "border-indigo-300 bg-white shadow-lg shadow-indigo-500/15"
                          : heroCard3D.hovered
                            ? "border-slate-200 shadow-md shadow-slate-200/70"
                            : "border-slate-200/80"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-lg font-black text-xs flex items-center justify-center ${stage.stepClass}`}>
                          {stage.step}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900">{stage.title}</div>
                          <div className="text-[11px] text-slate-500">{stage.subtitle}</div>
                        </div>
                      </div>
                      <span className={`text-[10px] font-bold border px-2 py-0.5 rounded ${stage.badgeClass}`}>
                        {stage.badge}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Compliance Row with 3D Pop Depth */}
                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]" style={{ transformStyle: "preserve-3d" }}>
                  <div
                    onMouseEnter={() => setHoveredInnerBox("guard")}
                    onMouseLeave={() => setHoveredInnerBox(null)}
                    style={getInnerBoxStyle("guard", 18)}
                    className={`px-3 py-2 rounded-lg border flex items-center gap-2 text-slate-700 font-semibold cursor-default ${
                      hoveredInnerBox === "guard"
                        ? "bg-white border-blue-300 shadow-md shadow-blue-500/15"
                        : heroCard3D.hovered
                          ? "bg-slate-50 border-slate-200 shadow-sm"
                          : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                    <span>Fullscreen &amp; Focus Guard</span>
                  </div>
                  <div
                    onMouseEnter={() => setHoveredInnerBox("compare")}
                    onMouseLeave={() => setHoveredInnerBox(null)}
                    style={getInnerBoxStyle("compare", 18)}
                    className={`px-3 py-2 rounded-lg border flex items-center gap-2 text-slate-700 font-semibold cursor-default ${
                      hoveredInnerBox === "compare"
                        ? "bg-white border-emerald-300 shadow-md shadow-emerald-500/15"
                        : heroCard3D.hovered
                          ? "bg-slate-50 border-slate-200 shadow-sm"
                          : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <UserCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Candidate Comparison</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= TRUST / KEY METRICS STRIP ================= */}
      <section id="pipeline" className="bg-slate-900 text-white py-10">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div>
              <div className="text-2xl md:text-3xl font-black">Multi-Stage</div>
              <div className="text-xs text-slate-300 font-semibold uppercase tracking-wider mt-1">
                Aptitude, Coding &amp; AI Interview
              </div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-black">Java Sandbox</div>
              <div className="text-xs text-slate-300 font-semibold uppercase tracking-wider mt-1">
                Hidden Test Case Evaluation
              </div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-black">AI Voice Rubric</div>
              <div className="text-xs text-slate-300 font-semibold uppercase tracking-wider mt-1">
                Objective Multi-Axis Scoring
              </div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-black">PDF &amp; Excel</div>
              <div className="text-xs text-slate-300 font-semibold uppercase tracking-wider mt-1">
                Instant Candidate Scorecards
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= ASSESSMENT FORMATS GRID ================= */}
      <section id="formats" className="py-16 bg-slate-50/70 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-12 space-y-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-bold uppercase tracking-wider">
              Comprehensive Evaluation Suite
            </span>
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">
              Built for Every Stage of Technical Hiring
            </h2>
            <p className="text-slate-600 text-sm">
              Combine objective aptitude drives, isolated Java coding rounds, and voice-based AI technical &amp; behavioral evaluations.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {assessmentFormats.map((fmt) => (
              <div
                key={fmt.title}
                className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3 hover:border-blue-300 hover:shadow-md transition-all text-left"
              >
                <div className="flex items-center justify-between">
                  <div className={`p-2.5 rounded-xl border ${fmt.accent}`}>
                    <fmt.icon className="h-4 w-4" />
                  </div>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                    {fmt.tag}
                  </span>
                </div>
                <h3 className="font-bold text-sm text-slate-900">{fmt.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{fmt.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= ENTERPRISE CAPABILITIES ================= */}
      <section id="capabilities" className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-12 space-y-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold uppercase tracking-wider">
              Enterprise Recruitment Infrastructure
            </span>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">
              High-Integrity Hiring Workflows
            </h2>
            <p className="text-slate-600 text-sm">
              Engineered to run campus qualifiers, lateral technical interviews, and mass hiring cohorts with zero manual friction.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {recruitmentCapabilities.map((f) => (
              <div
                key={f.title}
                className="bg-slate-50/70 border border-slate-200 rounded-2xl p-6 hover:bg-white hover:border-blue-200 hover:shadow-lg transition-all flex flex-col justify-between text-left"
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className="rounded-xl bg-blue-50 border border-blue-100 p-3 text-blue-600">
                      <f.icon className="h-5 w-5" />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                      {f.badge}
                    </span>
                  </div>
                  <h3 className="mb-2 font-extrabold text-base text-slate-900">{f.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{f.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= CTA BAND ================= */}
      <section className="py-16 bg-slate-50 border-t border-slate-200">
        <div className="max-w-3xl mx-auto px-6 text-center space-y-5">
          <Award className="mx-auto h-10 w-10 text-blue-600" />
          <h2 className="text-2xl md:text-3xl font-black text-slate-900">
            Ready to Join Your Scheduled Assessment?
          </h2>
          <p className="text-slate-600 text-sm leading-relaxed">
            Candidates can sign in with their assigned Register ID and 6-digit Security PIN to launch assessments, coding drives, or AI voice interviews.
          </p>
          <div>
            <Button
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-11 px-7 rounded-xl shadow-md shadow-blue-600/15 gap-2"
              onClick={() => navigate("/login")}
            >
              Candidate Assessment Login <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </section>

      {/* ================= FOOTER WITH SEPARATE STAFF AUTH LINKS ================= */}
      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-slate-600">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="SecureExam Pro Logo" className="h-8 w-8 object-contain" />
            <div className="flex flex-col text-left">
              <span className="font-extrabold text-slate-900 leading-none text-sm">SecureExam Pro</span>
              <span className="text-[11px] text-slate-500 mt-1 font-medium">
                Industry Employee Recruitment Platform • Under SR Ecosystem
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-semibold">
            <Link to="/login" className="text-slate-600 hover:text-blue-600 transition-colors">
              Candidate Portal
            </Link>
            <span className="text-slate-300">|</span>
            <Link
              to="/examiner-login"
              className="inline-flex items-center gap-1.5 text-slate-700 hover:text-indigo-600 transition-colors"
            >
              <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
              Examiner Login
            </Link>
            <Link
              to="/coreadmin-login"
              className="inline-flex items-center gap-1.5 text-slate-700 hover:text-slate-900 transition-colors"
            >
              <Lock className="h-3.5 w-3.5 text-slate-700" />
              Core Admin Login
            </Link>
          </div>

          <div className="text-left md:text-right text-[11px] text-slate-500">
            Developed by <span className="font-bold text-slate-800">Saran Velmurugan</span> • All Rights Reserved 2026
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
