import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Shield, Home, Lock, ArrowLeft, UserCheck, Cpu, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import axiosInstance from "@/config/axiosClient";
import { codingApi, setCodingToken } from "@/services/codingApi";
import { User } from "@/types/exam";
import Swal from "sweetalert2";

interface CoreAdminLoginProps {
  initialRole?: "examiner" | "admin";
}

const CoreAdminLogin = ({ initialRole = "admin" }: CoreAdminLoginProps) => {
  const [roleTab, setRoleTab] = useState<"examiner" | "admin">(initialRole);
  const [emailOrUsername, setEmailOrUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const { setUser } = useAuth();

  useEffect(() => {
    setRoleTab(initialRole);
    setError("");
  }, [initialRole]);

  const handleExaminerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!emailOrUsername.trim() || !password.trim()) {
      setError("Examiner Email Address and Password are required.");
      return;
    }

    setLoading(true);
    try {
      const cleanEmail = emailOrUsername.toLowerCase().trim();
      const res = await axiosInstance.post("/auth/login", {
        email: cleanEmail,
        password: password.trim(),
      });

      if (res.data && res.data.user) {
        const userWithTimestamp = {
          ...res.data.user,
          loginTimestamp: Date.now(),
        };
        setUser(userWithTimestamp);
        localStorage.setItem("user", JSON.stringify(userWithTimestamp));
        localStorage.setItem("coreAdmin", "true");
        if (res.data.token) {
          setCodingToken(res.data.token);
        } else {
          await codingApi.issueToken({ email: adminUser.email || cleanEmail, password: password.trim() }).catch(() => {});
        }

        Swal.fire({
          title: "Examiner Access Granted",
          text: `Logged in as ${userWithTimestamp.name || cleanEmail}`,
          icon: "success",
          timer: 1300,
          showConfirmButton: false,
        });
        navigate("/examiner");
      } else {
        setError(res.data.message || "Invalid examiner credentials.");
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || "Invalid examiner credentials or server connection failure.");
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!emailOrUsername.trim() || !password.trim()) {
      setError("Admin Username/Email and Master Password are required.");
      return;
    }

    setLoading(true);
    try {
      const savedAdmin = JSON.parse(
        localStorage.getItem("adminCredentials") ||
          '{"username":"coreadmin","password":"Secure@123","email":"coreadmin@secureexam.com"}'
      );

      const cleanId = emailOrUsername.trim();
      const isDefaultAdmin =
        (cleanId === savedAdmin.username || cleanId === savedAdmin.email) &&
        password.trim() === savedAdmin.password;

      if (isDefaultAdmin) {
        const adminUser: User = {
          id: "coreadmin_root",
          name: "Core System Admin",
          email: savedAdmin.email || "coreadmin@secureexam.com",
          role: "admin",
          loginTimestamp: Date.now(),
        };
        setUser(adminUser);
        localStorage.setItem("user", JSON.stringify(adminUser));
        localStorage.setItem("coreAdmin", "true");
        await codingApi.issueToken({ email: adminUser.email, password: savedAdmin.password }).catch(() => {});

        Swal.fire({
          title: "Core Admin Authenticated",
          text: "Opening SSMS 3.0 System Admin Console...",
          icon: "success",
          timer: 1300,
          showConfirmButton: false,
        });
        navigate("/system-admin");
        return;
      }

      const res = await axiosInstance.post("/auth/login", {
        email: cleanId,
        password: password.trim(),
      });

      if (res.data && res.data.user && res.data.user.role === "admin") {
        const adminUser = {
          ...res.data.user,
          loginTimestamp: Date.now(),
        };
        setUser(adminUser);
        localStorage.setItem("user", JSON.stringify(adminUser));
        localStorage.setItem("coreAdmin", "true");
        if (res.data.token) {
          setCodingToken(res.data.token);
        } else {
          await codingApi.issueToken({ email: cleanId, password: password.trim() }).catch(() => {});
        }

        Swal.fire({
          title: "Core Admin Authenticated",
          text: "Opening SSMS 3.0 System Admin Console...",
          icon: "success",
          timer: 1300,
          showConfirmButton: false,
        });
        navigate("/system-admin");
      } else {
        setError("Invalid master admin credentials.");
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || "Invalid master admin credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 font-sans items-center justify-center p-6 relative">
      {/* Top Bar */}
      <div className="absolute top-6 left-6 right-6 flex items-center justify-between z-10 max-w-6xl mx-auto">
        <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => navigate("/")}>
          <img src="/logo.png" alt="SecureExam Pro Logo" className="h-8 w-8 object-contain" />
          <div className="flex flex-col text-left">
            <span className="font-bold text-sm tracking-tight text-slate-900 leading-none">SecureExam Pro</span>
            <span className="text-[9px] text-slate-500 font-semibold uppercase tracking-wider mt-0.5">
              Staff Authentication Portal
            </span>
          </div>
        </div>
        <Button
          variant="outline"
          onClick={() => navigate("/")}
          className="text-slate-600 hover:text-slate-900 border-slate-200 bg-white text-xs font-semibold gap-1.5 h-9"
        >
          <Home className="h-3.5 w-3.5" /> Landing Page
        </Button>
      </div>

      {/* White Professional Staff Auth Card */}
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 shadow-xl relative">
        <div className="absolute top-6 right-6 text-slate-300">
          <Lock className="h-5 w-5" />
        </div>

        {/* Dedicated Examiner / Core Admin Switch */}
        <div className="flex bg-slate-100 p-1 rounded-xl mb-6">
          <button
            type="button"
            onClick={() => {
              setRoleTab("examiner");
              setError("");
            }}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              roleTab === "examiner"
                ? "bg-white text-indigo-600 shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" /> Examiner
          </button>
          <button
            type="button"
            onClick={() => {
              setRoleTab("admin");
              setError("");
            }}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              roleTab === "admin"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <Cpu className="h-3.5 w-3.5" /> Core Admin
          </button>
        </div>

        <div className="text-center mb-6 space-y-1.5">
          <div className="mx-auto inline-flex items-center justify-center w-11 h-11 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-600">
            <Shield className="h-5 w-5" />
          </div>
          <h2 className="text-xl font-black tracking-tight text-slate-900">
            {roleTab === "examiner" ? "Examiner Workstation Access" : "Core System Admin Console"}
          </h2>
          <p className="text-xs text-slate-500">
            {roleTab === "examiner"
              ? "Manage recruitment drives, coding papers, and live candidate interviews."
              : "Infrastructure Director access for traffic control, examiners, and platform oversight."}
          </p>
        </div>

        <form onSubmit={roleTab === "examiner" ? handleExaminerSubmit : handleAdminSubmit} className="space-y-4">
          <div className="space-y-1.5 text-left">
            <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-slate-400" />
              {roleTab === "examiner" ? "Examiner Email Address" : "Admin Username or Email"}
            </Label>
            <Input
              type={roleTab === "examiner" ? "email" : "text"}
              required
              placeholder={roleTab === "examiner" ? "examiner@company.com" : "e.g. coreadmin"}
              value={emailOrUsername}
              onChange={(e) => setEmailOrUsername(e.target.value)}
              className="bg-slate-50/60 border-slate-200 focus-visible:ring-indigo-500 text-slate-900 h-11 text-sm font-medium rounded-xl"
            />
          </div>

          <div className="space-y-1.5 text-left">
            <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              {roleTab === "examiner" ? "Examiner Password" : "Master Security Password"}
            </Label>
            <Input
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="bg-slate-50/60 border-slate-200 focus-visible:ring-indigo-500 text-slate-900 h-11 text-sm rounded-xl"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 p-3 text-xs text-red-600 border border-red-200 flex items-center gap-2 text-left font-medium">
              <Shield className="h-4 w-4 text-red-500 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <Button
            type="submit"
            disabled={loading}
            className={`w-full font-bold h-11 text-sm shadow-md transition-all mt-2 rounded-xl ${
              roleTab === "examiner"
                ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                : "bg-slate-900 hover:bg-slate-800 text-white"
            }`}
          >
            {loading
              ? "Verifying..."
              : roleTab === "examiner"
                ? "Login to Examiner Portal"
                : "Access System Admin Console"}
          </Button>
        </form>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 hover:underline"
          >
            <ArrowLeft className="h-3 w-3" /> Back to Recruitment Home
          </button>
        </div>
      </div>
    </div>
  );
};

export default CoreAdminLogin;
