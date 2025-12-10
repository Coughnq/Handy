/**
 * Gesture Recognizer Module
 * Detects and tracks gesture states from processed hand data
 */

export class GestureRecognizer {
    constructor(options = {}) {
        this.options = {
            // Pinch thresholds
            pinchStartThreshold: 0.08,    // Start pinch when distance < this
            pinchEndThreshold: 0.12,      // End pinch when distance > this
            pinchConfidenceMin: 0.7,
            
            // Grab thresholds
            grabMinCurledFingers: 3,
            
            // Push thresholds
            pushVelocityThreshold: 0.5,   // m/s
            pushPalmNormalThreshold: -0.5, // Palm facing forward
            
            // Temporal filtering
            gestureConfirmFrames: 2,      // Frames to confirm gesture
            
            ...options
        };
        
        // Gesture state per hand
        this.gestureState = {
            Left: this.createGestureState(),
            Right: this.createGestureState()
        };
        
        // Frame buffer for temporal consistency
        this.frameBuffer = {
            Left: [],
            Right: []
        };
    }
    
    createGestureState() {
        return {
            current: 'none',
            previous: 'none',
            confidence: 0,
            startTime: 0,
            data: {},
            isActive: false,
            confirmCount: 0
        };
    }
    
    recognize(processedData) {
        const gestures = [];
        
        for (const hand of processedData.hands) {
            const state = this.gestureState[hand.handedness];
            const detected = this.detectGesture(hand, state);
            
            // Apply temporal filtering
            const confirmed = this.confirmGesture(detected, hand.handedness);
            
            // Track state transitions
            const events = this.updateState(confirmed, hand.handedness);
            
            gestures.push({
                handedness: hand.handedness,
                gesture: confirmed,
                state: this.gestureState[hand.handedness],
                events
            });
        }
        
        // Clear state for hands not detected
        for (const side of ['Left', 'Right']) {
            if (!processedData.hands.find(h => h.handedness === side)) {
                const state = this.gestureState[side];
                if (state.current !== 'none') {
                    state.previous = state.current;
                    state.current = 'none';
                    state.isActive = false;
                    state.confirmCount = 0;
                }
                this.frameBuffer[side] = [];
            }
        }
        
        return gestures;
    }
    
    detectGesture(hand, state) {
        const detected = {
            type: 'open',
            confidence: 0.5,
            data: {}
        };
        
        // Get key points
        const thumbTip = hand.keyPoints.thumbTip;
        const indexTip = hand.keyPoints.indexTip;
        
        // Calculate pinch distance
        const pinchDistance = this.distance(thumbTip, indexTip);
        
        // Get incoming gesture from phone (includes curl detection)
        const phoneGesture = hand.gesture;
        
        // Pinch detection with hysteresis
        const isPinching = state.current === 'pinch'
            ? pinchDistance < this.options.pinchEndThreshold
            : pinchDistance < this.options.pinchStartThreshold;
        
        if (isPinching && phoneGesture.confidence > this.options.pinchConfidenceMin) {
            detected.type = 'pinch';
            detected.confidence = Math.max(0, 1 - pinchDistance / this.options.pinchStartThreshold);
            detected.data = {
                pinchPoint: {
                    x: (thumbTip.x + indexTip.x) / 2,
                    y: (thumbTip.y + indexTip.y) / 2,
                    z: (thumbTip.z + indexTip.z) / 2
                },
                distance: pinchDistance
            };
        }
        // Grab detection
        else if (phoneGesture.type === 'grab') {
            detected.type = 'grab';
            detected.confidence = phoneGesture.confidence;
            detected.data = {
                palmCenter: hand.palmCenter,
                grabStrength: phoneGesture.confidence
            };
        }
        // Push detection
        else if (
            phoneGesture.type === 'push' ||
            (hand.velocity.magnitude > this.options.pushVelocityThreshold &&
             hand.palmNormal.z < this.options.pushPalmNormalThreshold &&
             phoneGesture.type === 'open')
        ) {
            detected.type = 'push';
            detected.confidence = Math.min(1, hand.velocity.magnitude / this.options.pushVelocityThreshold);
            detected.data = {
                palmCenter: hand.palmCenter,
                velocity: hand.velocity,
                palmNormal: hand.palmNormal
            };
        }
        // Point detection
        else if (phoneGesture.type === 'point') {
            detected.type = 'point';
            detected.confidence = phoneGesture.confidence;
            detected.data = {
                direction: phoneGesture.data.pointDirection,
                indexTip
            };
        }
        // Open hand (default)
        else {
            detected.type = 'open';
            detected.confidence = 0.8;
            detected.data = {
                palmCenter: hand.palmCenter
            };
        }
        
        // Add common data
        detected.data.palmCenter = hand.palmCenter;
        detected.data.velocity = hand.velocity;
        
        return detected;
    }
    
    confirmGesture(detected, side) {
        const buffer = this.frameBuffer[side];
        buffer.push(detected);
        
        if (buffer.length > this.options.gestureConfirmFrames) {
            buffer.shift();
        }
        
        // Check if gesture is consistent across frames
        const type = detected.type;
        const consistentCount = buffer.filter(g => g.type === type).length;
        
        if (consistentCount >= this.options.gestureConfirmFrames) {
            // Confirmed - use latest data
            return detected;
        }
        
        // Not confirmed - use previous state or open
        const state = this.gestureState[side];
        if (state.current !== 'none' && state.isActive) {
            return {
                type: state.current,
                confidence: state.confidence,
                data: state.data
            };
        }
        
        return {
            type: 'open',
            confidence: 0.5,
            data: detected.data
        };
    }
    
    updateState(gesture, side) {
        const state = this.gestureState[side];
        const events = [];
        
        // Check for state changes
        if (gesture.type !== state.current) {
            // Gesture ended
            if (state.current !== 'none' && state.current !== 'open') {
                events.push({
                    type: 'gestureEnd',
                    gesture: state.current,
                    duration: performance.now() - state.startTime,
                    data: state.data
                });
            }
            
            // Gesture started
            if (gesture.type !== 'none' && gesture.type !== 'open') {
                events.push({
                    type: 'gestureStart',
                    gesture: gesture.type,
                    data: gesture.data
                });
            }
            
            // Update state
            state.previous = state.current;
            state.current = gesture.type;
            state.startTime = performance.now();
            state.isActive = gesture.type !== 'none' && gesture.type !== 'open';
        }
        
        // Update confidence and data
        state.confidence = gesture.confidence;
        state.data = gesture.data;
        
        // Continuous gesture events
        if (state.isActive) {
            events.push({
                type: 'gestureActive',
                gesture: state.current,
                duration: performance.now() - state.startTime,
                data: gesture.data
            });
        }
        
        return events;
    }
    
    distance(a, b) {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    
    getState(side) {
        return this.gestureState[side];
    }
    
    isGestureActive(side, gestureType) {
        const state = this.gestureState[side];
        return state.current === gestureType && state.isActive;
    }
    
    reset() {
        this.gestureState = {
            Left: this.createGestureState(),
            Right: this.createGestureState()
        };
        this.frameBuffer = { Left: [], Right: [] };
    }
}
