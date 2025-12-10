/**
 * Hand Tracker Module
 * Handles MediaPipe Hands integration for real-time hand tracking
 */

class HandTracker {
    constructor(options = {}) {
        this.options = {
            maxHands: 2,
            modelComplexity: 1,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5,
            smoothingFrames: 2,
            ...options
        };
        
        this.hands = null;
        this.camera = null;
        this.isRunning = false;
        this.callbacks = {
            onResults: null,
            onGesture: null,
            onFPS: null
        };
        
        // FPS tracking
        this.frameCount = 0;
        this.lastFPSTime = performance.now();
        this.currentFPS = 0;
        
        // Smoothing buffers
        this.smoothingBuffers = [[], []];
        
        // Gesture state
        this.gestureState = {
            left: { type: 'none', confidence: 0 },
            right: { type: 'none', confidence: 0 }
        };
    }
    
    async initialize() {
        try {
            this.hands = new Hands({
                locateFile: (file) => {
                    return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
                }
            });
            
            this.hands.setOptions({
                maxNumHands: this.options.maxHands,
                modelComplexity: this.options.modelComplexity,
                minDetectionConfidence: this.options.minDetectionConfidence,
                minTrackingConfidence: this.options.minTrackingConfidence
            });
            
            this.hands.onResults(this.processResults.bind(this));
            
            console.log('Hand tracker initialized');
            return true;
        } catch (error) {
            console.error('Failed to initialize hand tracker:', error);
            throw error;
        }
    }
    
    async startCamera(videoElement) {
        try {
            this.camera = new Camera(videoElement, {
                onFrame: async () => {
                    if (this.isRunning && this.hands) {
                        await this.hands.send({ image: videoElement });
                    }
                },
                width: 640,
                height: 480,
                facingMode: 'user'
            });
            
            await this.camera.start();
            this.isRunning = true;
            console.log('Camera started');
            return true;
        } catch (error) {
            console.error('Failed to start camera:', error);
            throw error;
        }
    }
    
    stop() {
        this.isRunning = false;
        if (this.camera) {
            this.camera.stop();
            this.camera = null;
        }
    }
    
    processResults(results) {
        // Calculate FPS
        this.frameCount++;
        const now = performance.now();
        if (now - this.lastFPSTime >= 1000) {
            this.currentFPS = this.frameCount;
            this.frameCount = 0;
            this.lastFPSTime = now;
            if (this.callbacks.onFPS) {
                this.callbacks.onFPS(this.currentFPS);
            }
        }
        
        // Process hand data
        const handData = {
            timestamp: now,
            hands: []
        };
        
        if (results.multiHandLandmarks && results.multiHandedness) {
            for (let i = 0; i < results.multiHandLandmarks.length; i++) {
                const landmarks = results.multiHandLandmarks[i];
                const handedness = results.multiHandedness[i];
                
                // Apply smoothing
                const smoothedLandmarks = this.smoothLandmarks(landmarks, i);
                
                // Detect gesture
                const gesture = this.detectGesture(smoothedLandmarks);
                
                const hand = {
                    handedness: handedness.label,
                    confidence: handedness.score,
                    landmarks: smoothedLandmarks.map(lm => ({
                        x: Math.round(lm.x * 1000) / 1000,
                        y: Math.round(lm.y * 1000) / 1000,
                        z: Math.round(lm.z * 1000) / 1000
                    })),
                    gesture: gesture
                };
                
                handData.hands.push(hand);
                
                // Store gesture state
                const side = handedness.label.toLowerCase();
                if (this.gestureState[side]) {
                    const prevGesture = this.gestureState[side].type;
                    this.gestureState[side] = { type: gesture.type, confidence: gesture.confidence };
                    
                    if (prevGesture !== gesture.type && this.callbacks.onGesture) {
                        this.callbacks.onGesture(side, gesture, prevGesture);
                    }
                }
            }
        }
        
        if (this.callbacks.onResults) {
            this.callbacks.onResults(handData, results);
        }
    }
    
    smoothLandmarks(landmarks, handIndex) {
        const buffer = this.smoothingBuffers[handIndex];
        buffer.push(landmarks);
        
        if (buffer.length > this.options.smoothingFrames) {
            buffer.shift();
        }
        
        if (buffer.length === 1) {
            return landmarks;
        }
        
        // Average across frames
        return landmarks.map((lm, i) => {
            let x = 0, y = 0, z = 0;
            for (const frame of buffer) {
                x += frame[i].x;
                y += frame[i].y;
                z += frame[i].z;
            }
            const count = buffer.length;
            return {
                x: x / count,
                y: y / count,
                z: z / count
            };
        });
    }
    
    detectGesture(landmarks) {
        // Landmark indices
        const THUMB_TIP = 4;
        const INDEX_TIP = 8;
        const MIDDLE_TIP = 12;
        const RING_TIP = 16;
        const PINKY_TIP = 20;
        
        const THUMB_IP = 3;
        const INDEX_MCP = 5;
        const MIDDLE_MCP = 9;
        const RING_MCP = 13;
        const PINKY_MCP = 17;
        
        const WRIST = 0;
        
        // Calculate pinch distance (thumb to index)
        const pinchDistance = this.distance(landmarks[THUMB_TIP], landmarks[INDEX_TIP]);
        
        // Check if fingers are curled
        const fingersCurled = this.areFingersCurled(landmarks);
        
        // Calculate palm center and velocity could be tracked here
        const palmCenter = this.calculatePalmCenter(landmarks);
        
        // Palm facing forward check
        const palmNormal = this.calculatePalmNormal(landmarks);
        
        // Determine gesture
        let gesture = { type: 'open', confidence: 0.8, data: {} };
        
        // Pinch detection
        if (pinchDistance < 0.08) {
            gesture = {
                type: 'pinch',
                confidence: Math.max(0, 1 - pinchDistance / 0.08),
                data: {
                    pinchPoint: {
                        x: (landmarks[THUMB_TIP].x + landmarks[INDEX_TIP].x) / 2,
                        y: (landmarks[THUMB_TIP].y + landmarks[INDEX_TIP].y) / 2,
                        z: (landmarks[THUMB_TIP].z + landmarks[INDEX_TIP].z) / 2
                    },
                    distance: pinchDistance
                }
            };
        }
        // Grab detection
        else if (fingersCurled.count >= 3) {
            gesture = {
                type: 'grab',
                confidence: fingersCurled.count / 4,
                data: {
                    palmCenter: palmCenter,
                    curledFingers: fingersCurled.fingers
                }
            };
        }
        // Push detection (open palm, fingers extended)
        else if (fingersCurled.count === 0 && palmNormal.z < -0.5) {
            gesture = {
                type: 'push',
                confidence: Math.abs(palmNormal.z),
                data: {
                    palmCenter: palmCenter,
                    palmNormal: palmNormal
                }
            };
        }
        // Point detection
        else if (!fingersCurled.fingers.index && fingersCurled.count >= 2) {
            gesture = {
                type: 'point',
                confidence: 0.7,
                data: {
                    pointDirection: this.getPointDirection(landmarks)
                }
            };
        }
        
        gesture.data.palmCenter = palmCenter;
        gesture.data.palmNormal = palmNormal;
        
        return gesture;
    }
    
    distance(a, b) {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = (a.z || 0) - (b.z || 0);
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    
    areFingersCurled(landmarks) {
        // Check each finger by comparing tip to MCP distance vs expected extended distance
        const fingers = {
            index: this.isFingerCurled(landmarks, 5, 6, 7, 8),
            middle: this.isFingerCurled(landmarks, 9, 10, 11, 12),
            ring: this.isFingerCurled(landmarks, 13, 14, 15, 16),
            pinky: this.isFingerCurled(landmarks, 17, 18, 19, 20)
        };
        
        return {
            fingers,
            count: Object.values(fingers).filter(v => v).length
        };
    }
    
    isFingerCurled(landmarks, mcp, pip, dip, tip) {
        // Finger is curled if tip is close to MCP (base)
        const mcpToTip = this.distance(landmarks[mcp], landmarks[tip]);
        const mcpToPip = this.distance(landmarks[mcp], landmarks[pip]);
        
        // Extended finger has tip far from MCP
        // Curled finger has tip close to MCP
        return mcpToTip < mcpToPip * 1.5;
    }
    
    calculatePalmCenter(landmarks) {
        // Average of wrist and MCP joints
        const indices = [0, 5, 9, 13, 17];
        let x = 0, y = 0, z = 0;
        for (const i of indices) {
            x += landmarks[i].x;
            y += landmarks[i].y;
            z += landmarks[i].z || 0;
        }
        return {
            x: x / indices.length,
            y: y / indices.length,
            z: z / indices.length
        };
    }
    
    calculatePalmNormal(landmarks) {
        // Calculate palm normal using cross product of vectors from wrist
        const wrist = landmarks[0];
        const indexMCP = landmarks[5];
        const pinkyMCP = landmarks[17];
        
        // Vector from wrist to index MCP
        const v1 = {
            x: indexMCP.x - wrist.x,
            y: indexMCP.y - wrist.y,
            z: (indexMCP.z || 0) - (wrist.z || 0)
        };
        
        // Vector from wrist to pinky MCP
        const v2 = {
            x: pinkyMCP.x - wrist.x,
            y: pinkyMCP.y - wrist.y,
            z: (pinkyMCP.z || 0) - (wrist.z || 0)
        };
        
        // Cross product
        const normal = {
            x: v1.y * v2.z - v1.z * v2.y,
            y: v1.z * v2.x - v1.x * v2.z,
            z: v1.x * v2.y - v1.y * v2.x
        };
        
        // Normalize
        const length = Math.sqrt(normal.x * normal.x + normal.y * normal.y + normal.z * normal.z);
        if (length > 0) {
            normal.x /= length;
            normal.y /= length;
            normal.z /= length;
        }
        
        return normal;
    }
    
    getPointDirection(landmarks) {
        const indexTip = landmarks[8];
        const indexMCP = landmarks[5];
        
        return {
            x: indexTip.x - indexMCP.x,
            y: indexTip.y - indexMCP.y,
            z: (indexTip.z || 0) - (indexMCP.z || 0)
        };
    }
    
    setOption(key, value) {
        this.options[key] = value;
        
        if (this.hands && ['minDetectionConfidence', 'minTrackingConfidence'].includes(key)) {
            this.hands.setOptions({
                [key]: value
            });
        }
        
        if (key === 'smoothingFrames') {
            this.smoothingBuffers = [[], []];
        }
    }
    
    on(event, callback) {
        if (this.callbacks.hasOwnProperty(event)) {
            this.callbacks[event] = callback;
        }
    }
    
    get fps() {
        return this.currentFPS;
    }
}

// Export for use in other modules
window.HandTracker = HandTracker;
