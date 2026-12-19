import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { requestEntireScreenStream } from "@/hooks/useEntireScreenShare";
import { useStudentProctorBroadcaster } from "@/hooks/useStudentProctorBroadcaster";

interface ClassroomProctorContextValue {
  activeClassroomCode: string;
  screenStream: MediaStream | null;
  cameraStream: MediaStream | null;
  isScreenShared: boolean;
  isCameraReady: boolean;
  screenError: string | null;
  cameraError: string | null;
  isRequestingMedia: boolean;
  environmentAlerts: string[];
  setEnvironmentAlerts: React.Dispatch<React.SetStateAction<string[]>>;
  startClassroomSession: (params: {
    classroomCode: string;
    studentEmail: string;
    studentName: string;
  }) => Promise<boolean>;
  requestClassroomScreenShare: () => Promise<boolean>;
  requestClassroomCamera: () => Promise<boolean>;
  stopClassroomProctor: () => void;
}

const ClassroomProctorContext = createContext<ClassroomProctorContextValue | null>(null);

export const ClassroomProctorProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeClassroomCode, setActiveClassroomCode] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [studentName, setStudentName] = useState("");

  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isRequestingMedia, setIsRequestingMedia] = useState(false);
  const [environmentAlerts, setEnvironmentAlerts] = useState<string[]>([]);

  const screenRef = useRef<MediaStream | null>(null);
  const camRef = useRef<MediaStream | null>(null);

  const isScreenShared = Boolean(
    screenStream && screenStream.getVideoTracks().some((t) => t.readyState === "live")
  );
  const isCameraReady = Boolean(
    cameraStream && cameraStream.getVideoTracks().some((t) => t.readyState === "live")
  );

  const requestClassroomCamera = useCallback(async (): Promise<boolean> => {
    if (camRef.current && camRef.current.getVideoTracks().some((t) => t.readyState === "live")) {
      setCameraStream(camRef.current);
      setCameraError(null);
      return true;
    }
    try {
      const cam = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240 },
        audio: false,
      });
      const track = cam.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          camRef.current = null;
          setCameraStream(null);
          setCameraError("Webcam disconnected. Re-enable camera access.");
        };
      }
      camRef.current = cam;
      setCameraStream(cam);
      setCameraError(null);
      return true;
    } catch (err: any) {
      setCameraError(err?.message || "Camera permission is required to join the proctored classroom.");
      return false;
    }
  }, []);

  const requestClassroomScreenShare = useCallback(async (): Promise<boolean> => {
    if (screenRef.current && screenRef.current.getVideoTracks().some((t) => t.readyState === "live")) {
      setScreenStream(screenRef.current);
      setScreenError(null);
      return true;
    }
    setIsRequestingMedia(true);
    setScreenError(null);
    const { stream, error } = await requestEntireScreenStream(() => {
      screenRef.current = null;
      setScreenStream(null);
      setScreenError("Entire screen share stopped. Re-share entire screen to continue in classroom.");
    });
    setIsRequestingMedia(false);

    if (error || !stream) {
      setScreenError(error || "You must share your entire screen to enter the classroom.");
      return false;
    }

    screenRef.current = stream;
    setScreenStream(stream);
    setScreenError(null);
    return true;
  }, []);

  const startClassroomSession = useCallback(
    async ({
      classroomCode,
      studentEmail: email,
      studentName: name,
    }: {
      classroomCode: string;
      studentEmail: string;
      studentName: string;
    }) => {
      setActiveClassroomCode(classroomCode.trim().toUpperCase());
      setStudentEmail(email.trim().toLowerCase());
      setStudentName(name.trim());
      setIsRequestingMedia(true);
      const camOk = await requestClassroomCamera();
      const scrOk = await requestClassroomScreenShare();
      setIsRequestingMedia(false);
      return camOk && scrOk;
    },
    [requestClassroomCamera, requestClassroomScreenShare]
  );

  const stopClassroomProctor = useCallback(() => {
    if (screenRef.current) {
      screenRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      screenRef.current = null;
    }
    if (camRef.current) {
      camRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      camRef.current = null;
    }
    setScreenStream(null);
    setCameraStream(null);
    setActiveClassroomCode("");
  }, []);

  useEffect(() => {
    return () => {
      stopClassroomProctor();
    };
  }, [stopClassroomProctor]);

  useStudentProctorBroadcaster({
    enabled: Boolean(activeClassroomCode && studentEmail && (isScreenShared || isCameraReady)),
    examType: "cbt",
    examCode: activeClassroomCode,
    studentEmail,
    studentName,
    screenStream,
    cameraStream,
    acquireFallbackCamera: false,
    environmentAlerts,
  });

  return (
    <ClassroomProctorContext.Provider
      value={{
        activeClassroomCode,
        screenStream,
        cameraStream,
        isScreenShared,
        isCameraReady,
        screenError,
        cameraError,
        isRequestingMedia,
        environmentAlerts,
        setEnvironmentAlerts,
        startClassroomSession,
        requestClassroomScreenShare,
        requestClassroomCamera,
        stopClassroomProctor,
      }}
    >
      {children}
    </ClassroomProctorContext.Provider>
  );
};

export function useClassroomProctor() {
  return useContext(ClassroomProctorContext);
}
