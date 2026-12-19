import BASE_URL from "@/config/api";

export function getProctorWsUrl(): string {
  const withoutApi = BASE_URL.replace(/\/api\/?$/, "");
  if (withoutApi.startsWith("https://")) {
    return `wss://${withoutApi.slice("https://".length)}/ws/proctor`;
  }
  if (withoutApi.startsWith("http://")) {
    return `ws://${withoutApi.slice("http://".length)}/ws/proctor`;
  }
  if (typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/ws/proctor`;
  }
  return "ws://localhost:5001/ws/proctor";
}

export function getRtcIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];
  const turnUrl = (import.meta as any).env?.VITE_TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: String(turnUrl),
      username: (import.meta as any).env?.VITE_TURN_USERNAME || undefined,
      credential: (import.meta as any).env?.VITE_TURN_CREDENTIAL || undefined,
    });
  }
  return servers;
}
