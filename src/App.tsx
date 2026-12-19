import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ExamStoreProvider } from "@/contexts/ExamStoreContext";
import { ClassroomProctorProvider } from "@/contexts/ClassroomProctorContext";

const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const SystemAdminPanel = lazy(() => import("./pages/SystemAdminPanel"));
import CoreAdminRoute from "@/routes/CoreAdminRoute";
import SystemAdminRoute from "@/routes/SystemAdminRoute";

const LandingPage = lazy(() => import("./pages/LandingPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const StudentDashboard = lazy(() => import("./pages/StudentDashboard"));
const ExamPage = lazy(() => import("./pages/ExamPage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const SignupPage = lazy(() => import("./pages/Signup"));
const CoreAdminLogin = lazy(() => import("./pages/CoreAdminLogin"));
const CodingExamWorkspacePage = lazy(() => import("./pages/CodingExamWorkspacePage"));
const InterviewSessionPage = lazy(() => import("./pages/InterviewSessionPage"));
const StudentClassroomPage = lazy(() => import("./pages/StudentClassroomPage"));

const queryClient = new QueryClient();

const ProtectedRoute = ({
  children,
  role,
}: {
  children: React.ReactNode;
  role: "admin" | "examiner" | "student";
}) => {
  const { user, isAuthenticated } = useAuth();
  const isCoreAdminSession = localStorage.getItem("coreAdmin") === "true";
  let storedUserRole = "";
  try {
    storedUserRole = JSON.parse(localStorage.getItem("user") || "{}")?.role || "";
  } catch {
    storedUserRole = "";
  }
  const effectiveRole = user?.role || storedUserRole || (isCoreAdminSession ? "admin" : "");
  const effectiveAuthed = isAuthenticated || isCoreAdminSession || Boolean(effectiveRole);

  if (!effectiveAuthed) return <Navigate to="/login" replace />;
  if (role === "admin" && effectiveRole !== "admin") return <Navigate to="/" replace />;
  if (role === "examiner" && effectiveRole !== "examiner" && effectiveRole !== "admin") {
    return <Navigate to="/" replace />;
  }
  if (role === "student" && !["student", "admin", "examiner"].includes(effectiveRole)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <ExamStoreProvider>
          <ClassroomProctorProvider>
            <BrowserRouter>
            <Suspense fallback={
              <div className="h-screen w-screen bg-slate-50 flex flex-col items-center justify-center text-slate-700 font-sans">
                <div className="fixed top-0 left-0 right-0 h-1 bg-slate-200 overflow-hidden">
                  <div className="h-full w-1/3 bg-blue-600 animate-pulse rounded-r-full" />
                </div>
                <div className="relative w-12 h-12 flex items-center justify-center">
                  <div className="absolute inset-0 border-[3px] border-blue-100 border-t-blue-600 rounded-full animate-spin" />
                  <span className="text-blue-700 font-black text-[10px] select-none">SEP</span>
                </div>
                <div className="mt-3 text-xs text-slate-500 font-semibold tracking-wide">
                  Loading workspace...
                </div>
              </div>
            }>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/coreadmin-login" element={<CoreAdminLogin initialRole="admin" />} />
                <Route path="/examiner-login" element={<CoreAdminLogin initialRole="examiner" />} />
                <Route
                  path="/coreadmin"
                  element={
                    <CoreAdminRoute>
                      <AdminDashboard />
                    </CoreAdminRoute>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <CoreAdminRoute>
                      <AdminDashboard />
                    </CoreAdminRoute>
                  }
                />
                <Route
                  path="/examiner"
                  element={
                    <CoreAdminRoute>
                      <AdminDashboard />
                    </CoreAdminRoute>
                  }
                />
                <Route
                  path="/system-admin"
                  element={
                    <SystemAdminRoute>
                      <SystemAdminPanel />
                    </SystemAdminRoute>
                  }
                />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<Navigate to="/login" replace />} />
                <Route
                  path="/student"
                  element={
                    <ProtectedRoute role="student">
                      <StudentDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route path="/exam/:code" element={<ExamPage />} />
                <Route
                  path="/coding-exam/:examId"
                  element={
                    <ProtectedRoute role="student">
                      <CodingExamWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/interview/:templateId"
                  element={
                    <ProtectedRoute role="student">
                      <InterviewSessionPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/classroom/:code"
                  element={
                    <ProtectedRoute role="student">
                      <StudentClassroomPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
          </ClassroomProctorProvider>
        </ExamStoreProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
