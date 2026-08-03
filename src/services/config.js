// services/config.js
//
// Single source of truth for the FastAPI backend URL. Change the IP here
// ONLY — chatService.js, storageService.js, and imageService.js all import
// AI_BACKEND_URL from this file instead of hardcoding their own copy.
//
// Common values:
//   Android emulator, backend running on your dev machine -> http://10.0.2.2:8000
//   Physical device (same Wi-Fi as your dev machine)       -> http://<your-machine-LAN-IP>:8000
//   iOS simulator                                          -> http://localhost:8000
//
// To find your machine's LAN IP:
//   Windows: ipconfig            (look for "IPv4 Address")


export const AI_BACKEND_URL = 'http://192.168.1.6:8000'; // Change this