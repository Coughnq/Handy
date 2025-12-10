/**
 * Hand Processor Module
 * Transforms and smooths hand tracking data for 3D world space
 */

export class HandProcessor {
    constructor(options = {}) {
        this.options = {
            // World space mapping
            worldWidth: 2.0,      // meters
            worldHeight: 1.5,     // meters
            worldDepth: 1.0,      // meters
            worldOffsetY: 0.5,    // Offset from ground
            
            // Smoothing
            smoothingFrames: 5,
            velocitySmoothing: 3,
            
            // One Euro Filter parameters
            useOneEuroFilter: true,
            minCutoff: 1.0,
            beta: 0.007,
            
            ...options
        };
        
        // Smoothing buffers per hand
        this.smoothingBuffers = {
            Left: [],
            Right: []
        };
        
        // Velocity tracking
        this.velocityBuffers = {
            Left: [],
            Right: []
        };
        
        this.lastPositions = {
            Left: null,
            Right: null
        };
        
        this.lastTimestamp = 0;
        
        // One Euro Filter state
        this.oneEuroFilters = {
            Left: {},
            Right: {}
        };
    }
    
    process(handData) {
        const deltaTime = handData.timestamp - this.lastTimestamp;
        this.lastTimestamp = handData.timestamp;
        
        const processedHands = [];
        
        for (const hand of handData.hands) {
            const side = hand.handedness;
            
            // Transform landmarks to world space
            const worldLandmarks = this.transformToWorldSpace(hand.landmarks);
            
            // Apply smoothing
            const smoothedLandmarks = this.smoothLandmarks(worldLandmarks, side);
            
            // Calculate palm center in world space
            const palmCenter = this.calculatePalmCenter(smoothedLandmarks);
            
            // Calculate velocity
            const velocity = this.calculateVelocity(palmCenter, side, deltaTime);
            
            // Calculate palm normal (for push detection)
            const palmNormal = this.calculatePalmNormal(smoothedLandmarks);
            
            // Get key points
            const keyPoints = this.extractKeyPoints(smoothedLandmarks);
            
            processedHands.push({
                handedness: side,
                confidence: hand.confidence,
                landmarks: smoothedLandmarks,
                gesture: hand.gesture,
                palmCenter,
                velocity,
                palmNormal,
                keyPoints
            });
        }
        
        // Update last positions for hands that weren't detected
        for (const side of ['Left', 'Right']) {
            if (!processedHands.find(h => h.handedness === side)) {
                this.lastPositions[side] = null;
                this.smoothingBuffers[side] = [];
                this.velocityBuffers[side] = [];
            }
        }
        
        return {
            timestamp: handData.timestamp,
            hands: processedHands
        };
    }
    
    transformToWorldSpace(landmarks) {
        return landmarks.map(lm => {
            // MediaPipe: x (0-1 left to right), y (0-1 top to bottom), z (relative depth)
            // World space: x (-1 to 1 left to right), y (0.5 to 2 bottom to top), z (-0.5 to 0.5 front to back)
            
            return {
                x: (lm.x - 0.5) * this.options.worldWidth,
                y: this.options.worldHeight - (lm.y * this.options.worldHeight) + this.options.worldOffsetY,
                z: -lm.z * this.options.worldDepth
            };
        });
    }
    
    smoothLandmarks(landmarks, side) {
        if (this.options.useOneEuroFilter) {
            return this.applyOneEuroFilter(landmarks, side);
        }
        
        // Simple moving average fallback
        const buffer = this.smoothingBuffers[side];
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
    
    applyOneEuroFilter(landmarks, side) {
        const filters = this.oneEuroFilters[side];
        const now = performance.now() / 1000; // Convert to seconds
        
        return landmarks.map((lm, i) => {
            const key = `lm_${i}`;
            
            if (!filters[key]) {
                filters[key] = {
                    x: this.createOneEuroFilter(),
                    y: this.createOneEuroFilter(),
                    z: this.createOneEuroFilter()
                };
            }
            
            return {
                x: this.filterValue(filters[key].x, lm.x, now),
                y: this.filterValue(filters[key].y, lm.y, now),
                z: this.filterValue(filters[key].z, lm.z, now)
            };
        });
    }
    
    createOneEuroFilter() {
        return {
            lastValue: null,
            lastFilteredValue: null,
            lastTime: null,
            dx: 0
        };
    }
    
    filterValue(filter, value, timestamp) {
        const { minCutoff, beta } = this.options;
        
        if (filter.lastValue === null) {
            filter.lastValue = value;
            filter.lastFilteredValue = value;
            filter.lastTime = timestamp;
            return value;
        }
        
        const dt = timestamp - filter.lastTime;
        if (dt <= 0) return filter.lastFilteredValue;
        
        // Derivative
        const dx = (value - filter.lastValue) / dt;
        const smoothedDx = this.lowPassFilter(dx, filter.dx, this.getAlpha(1.0, dt));
        filter.dx = smoothedDx;
        
        // Adaptive cutoff
        const cutoff = minCutoff + beta * Math.abs(smoothedDx);
        
        // Filtered value
        const alpha = this.getAlpha(cutoff, dt);
        const filtered = this.lowPassFilter(value, filter.lastFilteredValue, alpha);
        
        filter.lastValue = value;
        filter.lastFilteredValue = filtered;
        filter.lastTime = timestamp;
        
        return filtered;
    }
    
    getAlpha(cutoff, dt) {
        const tau = 1.0 / (2 * Math.PI * cutoff);
        return 1.0 / (1.0 + tau / dt);
    }
    
    lowPassFilter(value, previous, alpha) {
        return alpha * value + (1 - alpha) * previous;
    }
    
    calculatePalmCenter(landmarks) {
        // Average of wrist and finger MCPs
        const indices = [0, 5, 9, 13, 17];
        let x = 0, y = 0, z = 0;
        
        for (const i of indices) {
            x += landmarks[i].x;
            y += landmarks[i].y;
            z += landmarks[i].z;
        }
        
        return {
            x: x / indices.length,
            y: y / indices.length,
            z: z / indices.length
        };
    }
    
    calculateVelocity(palmCenter, side, deltaTime) {
        const lastPos = this.lastPositions[side];
        this.lastPositions[side] = { ...palmCenter };
        
        if (!lastPos || deltaTime <= 0) {
            return { x: 0, y: 0, z: 0, magnitude: 0 };
        }
        
        const dt = deltaTime / 1000; // Convert to seconds
        
        const rawVelocity = {
            x: (palmCenter.x - lastPos.x) / dt,
            y: (palmCenter.y - lastPos.y) / dt,
            z: (palmCenter.z - lastPos.z) / dt
        };
        
        // Smooth velocity
        const buffer = this.velocityBuffers[side];
        buffer.push(rawVelocity);
        
        if (buffer.length > this.options.velocitySmoothing) {
            buffer.shift();
        }
        
        // Average velocity
        let vx = 0, vy = 0, vz = 0;
        for (const v of buffer) {
            vx += v.x;
            vy += v.y;
            vz += v.z;
        }
        
        const count = buffer.length;
        const velocity = {
            x: vx / count,
            y: vy / count,
            z: vz / count
        };
        
        velocity.magnitude = Math.sqrt(
            velocity.x * velocity.x +
            velocity.y * velocity.y +
            velocity.z * velocity.z
        );
        
        return velocity;
    }
    
    calculatePalmNormal(landmarks) {
        // Cross product of vectors from wrist to index and pinky MCPs
        const wrist = landmarks[0];
        const indexMCP = landmarks[5];
        const pinkyMCP = landmarks[17];
        
        const v1 = {
            x: indexMCP.x - wrist.x,
            y: indexMCP.y - wrist.y,
            z: indexMCP.z - wrist.z
        };
        
        const v2 = {
            x: pinkyMCP.x - wrist.x,
            y: pinkyMCP.y - wrist.y,
            z: pinkyMCP.z - wrist.z
        };
        
        // Cross product
        const normal = {
            x: v1.y * v2.z - v1.z * v2.y,
            y: v1.z * v2.x - v1.x * v2.z,
            z: v1.x * v2.y - v1.y * v2.x
        };
        
        // Normalize
        const length = Math.sqrt(normal.x ** 2 + normal.y ** 2 + normal.z ** 2);
        if (length > 0) {
            normal.x /= length;
            normal.y /= length;
            normal.z /= length;
        }
        
        return normal;
    }
    
    extractKeyPoints(landmarks) {
        return {
            wrist: landmarks[0],
            thumbTip: landmarks[4],
            indexTip: landmarks[8],
            middleTip: landmarks[12],
            ringTip: landmarks[16],
            pinkyTip: landmarks[20],
            indexMCP: landmarks[5],
            middleMCP: landmarks[9],
            ringMCP: landmarks[13],
            pinkyMCP: landmarks[17]
        };
    }
    
    setCalibration(calibration) {
        // Apply custom calibration (min/max values from user calibration)
        if (calibration.xMin !== undefined) {
            this.options.xMin = calibration.xMin;
            this.options.xMax = calibration.xMax;
        }
        if (calibration.yMin !== undefined) {
            this.options.yMin = calibration.yMin;
            this.options.yMax = calibration.yMax;
        }
        if (calibration.zMin !== undefined) {
            this.options.zMin = calibration.zMin;
            this.options.zMax = calibration.zMax;
        }
    }
    
    reset() {
        this.smoothingBuffers = { Left: [], Right: [] };
        this.velocityBuffers = { Left: [], Right: [] };
        this.lastPositions = { Left: null, Right: null };
        this.oneEuroFilters = { Left: {}, Right: {} };
    }
}
