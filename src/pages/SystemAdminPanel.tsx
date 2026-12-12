import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Shield,
  Users,
  LogOut,
  RefreshCw,
  UserPlus,
  FileSpreadsheet,
  ArrowRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import UsersManagement from "@/components/UsersManagement";
import axiosInstance from "@/config/axiosClient";
import { useAuth } from "@/contexts/AuthContext";

export const SystemAdminPanel: React.FC = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [activeTab, setActiveTab] = useState<"examiners" | "students" | "bulk">("examiners");
  const [userCounts, setUserCounts] = useState<{ examiners: number; students: number }>({
    examiners: 0,
    students: 0,
  });
  const [refreshingStats, setRefreshingStats] = useState(false);

  const fetchAdminStats = async () => {
    setRefreshingStats(true);
    try {
      const [examinersRes, studentsRes] = await Promise.all([
        axiosInstance.get("/auth/examiners"),
        axiosInstance.get("/auth/students"),
      ]);
      const exList = examinersRes.data || [];
      const stList = studentsRes.data || [];
      setUserCounts({
        examiners: exList.length,
        students: stList.length,
      });
    } catch (err) {
      console.error("Failed to load directory counts", err);
    } finally {
      setRefreshingStats(false);
    }
  };

  useEffect(() => {
    fetchAdminStats();
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("coreAdmin");
    localStorage.removeItem("user");
    logout();
    navigate("/coreadmin-login");
  };

  return (
    <div className="h-screen w-full overflow-hidden bg-[#f8fafc] flex font-sans">
      {/* ================= SIDEBAR ================= */}
      <aside className="w-64 sticky top-0 h-screen overflow-hidden bg-slate-900 text-slate-300 flex flex-col justify-between flex-shrink-0 border-r border-slate-800">
        <div>
          {/* Brand Header */}
          <div className="p-6 border-b border-slate-800 flex items-center gap-3">
            <div className="w-9 h-9 bg-cyan-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-cyan-500/20">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-black text-white tracking-wider uppercase">System Admin</h1>
              <span className="text-[10px] text-slate-400 uppercase font-semibold">User &amp; Personnel Director</span>
            </div>
          </div>

          {/* Nav Links */}
          <nav className="p-4 space-y-1.5">
            <div className="px-3 mb-2">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                User Accounts
              </span>
            </div>

            <button
              onClick={() => setActiveTab("examiners")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === "examiners"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-600/20"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3">
                <Users className="h-4 w-4" />
                <span>Examiners Directory</span>
              </span>
              <span className="text-[10px] font-mono bg-slate-800/80 px-1.5 py-0.5 rounded">{userCounts.examiners}</span>
            </button>

            <button
              onClick={() => setActiveTab("students")}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === "students"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-600/20"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3">
                <UserPlus className="h-4 w-4" />
                <span>Student Accounts</span>
              </span>
              <span className="text-[10px] font-mono bg-slate-800/80 px-1.5 py-0.5 rounded">{userCounts.students}</span>
            </button>

            <button
              onClick={() => setActiveTab("bulk")}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === "bulk"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-600/20"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Bulk Student Import</span>
            </button>
          </nav>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 space-y-2">
          <Button
            onClick={() => navigate("/coreadmin")}
            variant="ghost"
            className="w-full text-slate-300 hover:text-white hover:bg-slate-800 text-xs font-bold gap-2 justify-start h-10 rounded-xl"
          >
            <ArrowRight className="h-3.5 w-3.5 text-blue-400" /> Open Examiner Portal
          </Button>

          <Button
            onClick={handleLogout}
            variant="ghost"
            className="w-full text-red-400 hover:text-red-300 hover:bg-red-950/30 text-xs font-bold gap-2 justify-start h-10 rounded-xl"
          >
            <LogOut className="h-4 w-4" /> Core Admin Logout
          </Button>
        </div>
      </aside>

      {/* ================= MAIN CONTENT AREA ================= */}
      <main className="flex-1 flex flex-col h-screen min-w-0 min-h-0 overflow-hidden">
        {/* Top Header */}
        <header className="bg-white border-b border-slate-200 h-16 flex items-center justify-between px-8 flex-shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-black text-slate-900 uppercase tracking-wider">
              {activeTab === "examiners"
                ? "Examiner Accounts & Personnel Directory"
                : activeTab === "students"
                ? "Student Accounts, Register IDs & 6-Digit PINs"
                : "Bulk & Single Student Provisioning Import"}
            </h2>
            <Badge className="bg-cyan-100 text-cyan-800 border border-cyan-200 text-[10px] font-bold">
              CORE SYSTEM ADMIN
            </Badge>
          </div>

          <Button
            onClick={fetchAdminStats}
            disabled={refreshingStats}
            variant="outline"
            size="sm"
            className="h-8 text-xs font-bold gap-1.5 border-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-blue-600 ${refreshingStats ? "animate-spin" : ""}`} /> Refresh Directory
          </Button>
        </header>

        {/* Content Body */}
        <div className="p-8 flex-1 min-h-0 overflow-y-auto space-y-6">
          <UsersManagement
            activeSection={activeTab}
            hideSectionHeader
            onCountsChange={setUserCounts}
          />
        </div>
      </main>
    </div>
  );
};

export default SystemAdminPanel;
