# 🖐️ Hand Physics Sandbox

A web-based hand tracking system that uses your iPhone's camera to control a 3D physics sandbox on your Windows laptop. Experience the magic of manipulating physics objects with intuitive hand gestures!

![Demo](https://via.placeholder.com/800x400?text=Hand+Physics+Sandbox)

## ✨ Features

- **Real-time Hand Tracking** - Uses MediaPipe Hands for browser-based hand tracking via iPhone camera
- **3D Physics Environment** - Powered by Three.js and Cannon.js for realistic physics simulation
- **Intuitive Gestures**:
  - 🤏 **Pinch** - Grab small objects with thumb and index finger
  - ✊ **Grab** - Hold larger objects with a closed fist
  - 🖐️ **Push** - Apply force with an open palm
  - 🎯 **Throw** - Release objects with velocity
- **Multiple Object Types** - Cubes, spheres, cylinders, capsules, and planks
- **Material System** - Wood, metal, rubber, and ice with different physics properties
- **Save/Load System** - Persist your creations with localStorage
- **Low Latency** - WebRTC for peer-to-peer communication (<100ms latency)

## 🚀 Quick Start

### Prerequisites

- Node.js v18 or higher
- A modern browser (Chrome/Edge recommended)
- iPhone with a recent iOS version (Safari or Chrome)
- Both devices on the same WiFi network

### Installation

1. **Clone the repository**
   ```bash
   cd /workspace
   ```

2. **Install server dependencies**
   ```bash
   cd server
   npm install
   ```

3. **Install laptop app dependencies**
   ```bash
   cd ../laptop
   npm install
   ```

4. **Start the server**
   ```bash
   cd ../server
   npm start
   ```

5. **Open the applications**
   - **Laptop**: Open `http://localhost:3000/laptop-dev/` in your browser
   - **iPhone**: Open `http://<YOUR_COMPUTER_IP>:3000/phone/` in Safari
     - Find your IP with `ipconfig` (Windows) or `ifconfig` (Mac/Linux)

### Connecting

1. On your iPhone, the app will generate a 6-digit room code
2. Enter this code on the laptop app
3. Allow camera access on your phone
4. Start manipulating objects with your hands!

## 📁 Project Structure

```
hand-physics-sandbox/
├── server/                  # Signaling server (Node.js)
│   ├── server.js           # Express + Socket.io + PeerJS
│   └── package.json
├── phone/                   # iPhone web app
│   ├── index.html          # Main HTML
│   ├── styles.css          # Styling
│   ├── app.js              # Main controller
│   ├── hand-tracker.js     # MediaPipe integration
│   └── network.js          # WebRTC/Socket handling
├── laptop/                  # Laptop application
│   ├── index.html          # Main HTML
│   ├── styles.css          # Styling
│   ├── vite.config.js      # Vite configuration
│   ├── package.json
│   └── src/
│       ├── main.js         # Entry point
│       ├── network.js      # WebRTC connection
│       ├── hand-processor.js    # Hand data processing
│       ├── gesture-recognizer.js # Gesture detection
│       ├── physics-world.js     # Cannon.js physics
│       ├── scene-renderer.js    # Three.js rendering
│       ├── input-handler.js     # Gesture → Physics mapping
│       ├── ui-manager.js        # UI/HUD management
│       └── save-load.js         # Persistence
└── README.md
```

## 🎮 Controls

### Hand Gestures

| Gesture | Action | Description |
|---------|--------|-------------|
| 🤏 Pinch | Grab object | Touch thumb and index finger together |
| ✊ Grab | Grab object | Close your fist with fingers curled |
| 🖐️ Push | Apply force | Open palm, move forward quickly |
| Release | Throw | Open pinch/grab with velocity |

### UI Controls

- **Spawn Menu** (bottom) - Click icons to spawn objects
- **Settings** (top right gear) - Adjust physics, graphics, save/load
- **HUD** (top left) - FPS, latency, object count

## ⚙️ Configuration

### Physics Settings

- **Gravity** - 0 to 20 m/s² (default: 9.82)
- **Time Scale** - 0.1x to 2x speed
- **Throw Power** - 0.5x to 5x multiplier

### Graphics Settings

- **Hand Visualization** - Spheres, skeleton, ghost hands, minimal, or hidden
- **Shadows** - Toggle shadow rendering
- **Grid** - Toggle floor grid

## 🔧 Development

### Running in Development Mode

For the laptop app with hot reload:

```bash
cd laptop
npm run dev
```

Then open `http://localhost:5173` for the Vite dev server.

### Building for Production

```bash
cd laptop
npm run build
```

Built files will be in `laptop/dist/`.

## 🌐 Network Architecture

```
[iPhone - Safari]
    ↓ MediaPipe Hands (in-browser ML)
[WebRTC Data Channel / Socket.io fallback]
    ↓ Hand position packets (~30 FPS, <1KB each)
[Laptop - Chrome/Edge]
    ↓ Three.js + Cannon.js
[Physics Simulation + 3D Rendering]
```

## 📊 Performance Targets

- End-to-end latency: <100ms (target: <50ms)
- Laptop rendering: 60 FPS
- Phone hand tracking: 30 FPS
- Hand tracking uptime: >95%
- Max objects: 50+

## 🛠️ Technologies Used

- **[MediaPipe Hands](https://google.github.io/mediapipe/solutions/hands.html)** - Browser-based hand tracking
- **[Three.js](https://threejs.org/)** - 3D rendering and WebGL
- **[Cannon-es](https://github.com/pmndrs/cannon-es)** - Physics engine
- **[PeerJS](https://peerjs.com/)** - Simplified WebRTC
- **[Socket.io](https://socket.io/)** - Real-time communication fallback
- **[Vite](https://vitejs.dev/)** - Build tool

## 🐛 Troubleshooting

### Connection Issues

- Ensure both devices are on the same WiFi network
- Check that no firewall is blocking port 3000
- Try using the IP address instead of localhost on the phone
- If WebRTC fails, the app will automatically fall back to Socket.io

### Hand Tracking Issues

- Ensure good lighting conditions
- Keep hands within camera view
- Avoid complex backgrounds
- Try adjusting detection confidence in phone settings

### Performance Issues

- Close other browser tabs
- Reduce object count
- Disable shadows in settings
- Use Chrome/Edge for best performance

## 📝 License

MIT License - feel free to use and modify!

## 🙏 Acknowledgments

- Google MediaPipe team for the amazing hand tracking
- Three.js community for the excellent 3D library
- Cannon.js/Cannon-es for the physics engine
- PeerJS for simplifying WebRTC
