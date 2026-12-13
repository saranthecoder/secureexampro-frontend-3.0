import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect
} from "react";
import { User } from "@/types/exam";
import { clearCodingToken } from "@/services/codingApi";

interface AuthContextType {
  user: User | null;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  login: (
    email: string,
    password: string,
    role: "admin" | "student"
  ) => Promise<boolean>;
  signup: (
    name: string,
    email: string,
    password: string,
    role: "admin" | "student"
  ) => Promise<boolean>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

import BASE_URL from "@/config/api";


function resolveInitialAuthUser(): User | null {
  const isCoreAdminFlag = localStorage.getItem("coreAdmin") === "true";
  const storedUser = localStorage.getItem("user");
  const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

  if (storedUser) {
    try {
      const parsedUser = JSON.parse(storedUser);
      const isStaffRole = parsedUser?.role === "admin" || parsedUser?.role === "examiner";
      if (isStaffRole || isCoreAdminFlag) {
        if (!parsedUser.loginTimestamp) {
          parsedUser.loginTimestamp = Date.now();
          localStorage.setItem("user", JSON.stringify(parsedUser));
        }
        return parsedUser;
      }
      if (parsedUser.loginTimestamp && Date.now() - parsedUser.loginTimestamp < TWELVE_HOURS_MS) {
        return parsedUser;
      }
      localStorage.removeItem("user");
      return null;
    } catch {
      localStorage.removeItem("user");
    }
  }

  if (isCoreAdminFlag) {
    try {
      const savedAdmin = JSON.parse(localStorage.getItem("adminCredentials") || "{}");
      const fallbackAdmin: User = {
        id: "coreadmin_root",
        name: "Core System Admin",
        email: savedAdmin.email || "coreadmin@secureexam.com",
        role: "admin",
        loginTimestamp: Date.now(),
      };
      localStorage.setItem("user", JSON.stringify(fallbackAdmin));
      return fallbackAdmin;
    } catch {
      // ignore storage errors
    }
  }

  return null;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children
}) => {
  const [user, setUser] = useState<User | null>(() => resolveInitialAuthUser());

  // Verify 12-hour expiration on interval for student sessions (keep active Core Admin / Examiner QA sessions alive)
  useEffect(() => {
    if (!user || !user.loginTimestamp) return;
    if (
      localStorage.getItem("coreAdmin") === "true" ||
      user.role === "admin" ||
      user.role === "examiner"
    ) {
      return;
    }
    const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
    const checkExpiry = () => {
      if (Date.now() - user.loginTimestamp! >= TWELVE_HOURS_MS) {
        localStorage.removeItem("user");
        setUser(null);
      }
    };
    const interval = setInterval(checkExpiry, 60000);
    return () => clearInterval(interval);
  }, [user]);

  // ✅ LOGIN
  const login = useCallback(
    async (
      email: string,
      password: string,
      role: "admin" | "student"
    ): Promise<boolean> => {
      try {
        const res = await fetch(`${BASE_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password })
        });

        const data = await res.json();

        if (!res.ok) return false;

        // Role validation
        if (data.user.role !== role) return false;

        setUser(data.user);
        localStorage.setItem("user", JSON.stringify(data.user));

        return true;
      } catch (error) {
        console.error(error);
        return false;
      }
    },
    []
  );

  // ✅ SIGNUP
  const signup = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      role: "admin" | "student"
    ): Promise<boolean> => {
      try {
        const res = await fetch(`${BASE_URL}/auth/signup`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password, role })
        });

        const data = await res.json();

        if (!res.ok) return false;

        // Auto-login after signup
        setUser(data.user);
        localStorage.setItem("user", JSON.stringify(data.user));

        return true;
      } catch (error) {
        console.error(error);
        return false;
      }
    },
    []
  );

  const logout = useCallback(() => {
    setUser(null);
    localStorage.removeItem("user");
    localStorage.removeItem("coreAdmin");
    clearCodingToken();
    try {
      sessionStorage.removeItem("sepCodingTabSessionId");
    } catch {}
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        login,
        signup,
        logout,
        isAuthenticated: !!user
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
