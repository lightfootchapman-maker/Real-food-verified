import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.realfoodverified.app",
  appName: "Real Food Verified",
  webDir: "dist",
  server: {
    iosScheme: "capacitor",
    hostname: "localhost",
  },
  ios: {
    contentInset: "automatic",
    backgroundColor: "#FAF4E8",
  },
};

export default config;
