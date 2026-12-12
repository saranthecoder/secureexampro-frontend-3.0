import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Shield, CheckCircle2, Lock, Sparkles, LogIn, Hash, KeyRound, ArrowLeft } from "lucide-react";
import Loader from "@/components/Loader";
import Swal from "sweetalert2";
import axiosInstance from "@/config/axiosClient";
import { codingApi } from "@/services/codingApi";

const LoginPage = () => {
  const [registerId, setRegisterId] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const { setUser } = useAuth();
  const navigate = useNavigate();

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!registerId.trim() || !pin.trim()) {
      setError("Register ID / Roll Number and 6-digit PIN are required.");
      return;
    }

    if (pin.trim().length !== 6) {
      setError("PIN must be a 6-digit number assigned by your recruitment coordinator.");
      return;
    }

    setLoading(true);
    try {
      const cleanReg = registerId.trim().toUpperCase();
      const cleanPin = pin.trim();

      const res = await axiosInstance.post("/auth/student-login", {
        registerId: cleanReg,
        rollNumber: cleanReg,
        pin: cleanPin,
      });

      if (res.data && res.data.user) {
        const userWithTimestamp = {
          ...res.data.user,
          loginTimestamp: Date.now(),
        };
        setUser(userWithTimestamp);
        localStorage.setItem("user", JSON.stringify(userWithTimestamp));
        await codingApi.issueToken({ registerId: cleanReg, rollNumber: cleanReg, pin: cleanPin }).catch(() => {});

        Swal.fire({
          title: "Welcome Candidate",
          text: `Authenticated as ${res.data.user.name || cleanReg}`,
          icon: "success",
          timer: 1500,
          showConfirmButton: false,
        });

        navigate("/student");
      } else {
        setError(res.data.message || "Failed to authenticate candidate credentials.");
      }
    } catch (err: any) {
      console.error(err);
      setError(err?.response?.data?.message || "Network error. Could not connect to authentication server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {loading && <Loader message="Authenticating candidate session..." />}
      <div className="flex min-h-screen bg-slate-50 font-sans">
        {/* ================= LEFT BRAND SECTION (WHITE CORPORATE THEME) ================= */}
        <div className="relative hidden w-1/2 overflow-hidden bg-white border-r border-slate-200 lg:flex flex-col justify-between text-slate-900 p-12">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => navigate("/")}>
              <img src="/logo.png" alt="SecureExam Pro Logo" className="h-9 w-9 object-contain" />
              <div className="flex flex-col text-left">
                <span className="font-black text-slate-900 text-lg leading-none tracking-tight">SecureExam Pro</span>
                <span className="text-[10px] text-blue-700 font-bold tracking-wider uppercase mt-0.5">
                  Industry Recruitment Portal
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate("/")}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
            </button>
          </div>

          <div className="max-w-md mx-auto space-y-6 my-auto text-left">
            <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 border border-blue-200 px-3.5 py-1 text-xs text-blue-700 font-bold uppercase tracking-wider">
              <Shield className="h-3.5 w-3.5" /> Candidate Assessment Onboarding
            </div>

            <h1 className="text-3xl md:text-4xl font-black tracking-tight text-slate-900 leading-tight">
              Candidate Assessment
              <br />
              <span className="text-blue-600">&amp; Interview Gateway.</span>
            </h1>

            <p className="text-slate-600 text-sm leading-relaxed">
              Sign in using your official Candidate Register ID and 6-digit Security PIN to access scheduled technical screenings, Java coding rounds, or AI Voice interviews.
            </p>

            <div className="space-y-2.5 pt-2 text-xs text-slate-700 font-medium">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />
                Join recruitment drives seamlessly via Assessment Access Code
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                Sandboxed Java Coding Platform with live output console
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-indigo-600 shrink-0" />
                AI Voice Technical &amp; HR Interviews with performance scorecards
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 flex justify-between border-t border-slate-100 pt-4">
            <span>SR Ecosystem Recruitment Platform</span>
            <span>© 2026 SecureExam Pro</span>
          </div>
        </div>

        {/* ================= RIGHT CANDIDATE LOGIN CARD ================= */}
        <div className="flex w-full items-center justify-center px-6 lg:w-1/2 bg-slate-50">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 md:p-10 shadow-lg relative">
            <div className="absolute top-6 right-6 text-slate-300">
              <Lock className="h-5 w-5" />
            </div>

            <div className="text-center mb-7">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center justify-center gap-1.5">
                <Sparkles className="h-5 w-5 text-blue-600" />
                Candidate Portal Login
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Enter your assigned Register ID / Roll Number and 6-digit PIN.
              </p>
            </div>

            <form onSubmit={handleStudentLogin} className="space-y-4 text-left">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Hash className="h-3.5 w-3.5 text-slate-400" />
                  Register ID / Roll Number <span className="text-red-500">*</span>
                </Label>
                <Input
                  type="text"
                  required
                  placeholder="e.g. 23691A3343"
                  value={registerId}
                  onChange={(e) => setRegisterId(e.target.value)}
                  className="bg-slate-50/60 border-slate-200 focus-visible:ring-blue-500 h-11 text-sm font-bold text-slate-800 rounded-xl uppercase tracking-wider"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                  6-Digit Security PIN <span className="text-red-500">*</span>
                </Label>
                <Input
                  type="password"
                  required
                  maxLength={6}
                  placeholder="••••••"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  className="bg-slate-50/60 border-slate-200 focus-visible:ring-blue-500 h-11 text-sm font-black text-slate-800 rounded-xl tracking-widest text-center"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 p-3.5 text-xs text-red-600 border border-red-200 flex items-center gap-2 font-medium">
                  <Shield className="h-4 w-4 text-red-500 shrink-0" />
                  {error}
                </div>
              )}

              <Button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold h-11 text-sm shadow-md transition-all mt-4 rounded-xl flex items-center justify-center gap-2"
              >
                <LogIn className="h-4 w-4" /> Login to Candidate Portal
              </Button>
            </form>

            <div className="mt-6 text-center lg:hidden">
              <button
                type="button"
                onClick={() => navigate("/")}
                className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 hover:underline"
              >
                <ArrowLeft className="h-3 w-3" /> Back to Home Page
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default LoginPage;
