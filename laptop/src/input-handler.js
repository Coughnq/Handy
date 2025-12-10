/**
 * Input Handler Module
 * Maps hand gestures to physics interactions
 */

export class InputHandler {
    constructor(physicsWorld, sceneRenderer, gestureRecognizer, settings) {
        this.physics = physicsWorld;
        this.renderer = sceneRenderer;
        this.gestures = gestureRecognizer;
        this.settings = settings;
        
        // Interaction state per hand
        this.handState = {
            Left: this.createHandState(),
            Right: this.createHandState()
        };
        
        // Push cooldown
        this.pushCooldown = 0;
        this.PUSH_COOLDOWN_TIME = 200; // ms
    }
    
    createHandState() {
        return {
            isGrabbing: false,
            grabbedObjectId: null,
            hoverObjectId: null,
            lastPinchPoint: null,
            grabStartTime: 0
        };
    }
    
    handleHandInput(handData, gestures) {
        for (const gestureData of gestures) {
            const side = gestureData.handedness;
            const hand = handData.hands.find(h => h.handedness === side);
            
            if (!hand) continue;
            
            const state = this.handState[side];
            
            // Process gesture events
            for (const event of gestureData.events) {
                switch (event.type) {
                    case 'gestureStart':
                        this.handleGestureStart(side, event, hand);
                        break;
                    case 'gestureEnd':
                        this.handleGestureEnd(side, event, hand);
                        break;
                    case 'gestureActive':
                        this.handleGestureActive(side, event, hand);
                        break;
                }
            }
            
            // Update hover state
            this.updateHover(side, hand);
        }
    }
    
    handleGestureStart(side, event, hand) {
        const state = this.handState[side];
        
        switch (event.gesture) {
            case 'pinch':
                this.startGrab(side, hand, event.data.pinchPoint);
                break;
                
            case 'grab':
                this.startGrab(side, hand, hand.palmCenter);
                break;
                
            case 'push':
                this.handlePush(side, hand);
                break;
        }
    }
    
    handleGestureEnd(side, event, hand) {
        const state = this.handState[side];
        
        switch (event.gesture) {
            case 'pinch':
            case 'grab':
                if (state.isGrabbing) {
                    this.endGrab(side, hand);
                }
                break;
        }
    }
    
    handleGestureActive(side, event, hand) {
        const state = this.handState[side];
        
        switch (event.gesture) {
            case 'pinch':
                if (state.isGrabbing) {
                    this.updateGrab(side, event.data.pinchPoint);
                }
                break;
                
            case 'grab':
                if (state.isGrabbing) {
                    this.updateGrab(side, hand.palmCenter);
                }
                break;
                
            case 'push':
                this.handlePush(side, hand);
                break;
        }
    }
    
    startGrab(side, hand, grabPoint) {
        const state = this.handState[side];
        
        // Find nearest object to grab point
        const nearest = this.physics.findNearestObject(grabPoint, 0.2);
        
        if (nearest) {
            // Check if already grabbed by other hand
            const otherId = nearest.body.userData.id;
            const otherSide = side === 'Left' ? 'Right' : 'Left';
            
            if (this.handState[otherSide].grabbedObjectId === otherId) {
                // Steal from other hand
                this.endGrab(otherSide, null);
            }
            
            // Check if already grabbed
            if (this.physics.isGrabbed(otherId)) {
                return;
            }
            
            // Start grab
            this.physics.grabObject(nearest.body, grabPoint);
            
            state.isGrabbing = true;
            state.grabbedObjectId = otherId;
            state.lastPinchPoint = { ...grabPoint };
            state.grabStartTime = performance.now();
            
            // Update renderer
            this.renderer.setGrabbed(otherId, true);
            this.renderer.clearHighlight();
            
            console.log(`Grabbed object ${otherId} with ${side} hand`);
        }
    }
    
    updateGrab(side, grabPoint) {
        const state = this.handState[side];
        
        if (!state.isGrabbing || state.grabbedObjectId === null) return;
        
        // Update physics constraint
        this.physics.updateGrab(state.grabbedObjectId, grabPoint);
        state.lastPinchPoint = { ...grabPoint };
    }
    
    endGrab(side, hand) {
        const state = this.handState[side];
        
        if (!state.isGrabbing || state.grabbedObjectId === null) return;
        
        // Calculate throw velocity
        let throwVelocity = null;
        if (hand && hand.velocity) {
            throwVelocity = {
                x: hand.velocity.x * this.settings.throwPower,
                y: hand.velocity.y * this.settings.throwPower,
                z: hand.velocity.z * this.settings.throwPower
            };
        }
        
        // Release object
        this.physics.releaseObject(state.grabbedObjectId, throwVelocity);
        
        // Update renderer
        this.renderer.setGrabbed(state.grabbedObjectId, false);
        
        console.log(`Released object ${state.grabbedObjectId} with ${side} hand`);
        
        // Clear state
        state.isGrabbing = false;
        state.grabbedObjectId = null;
        state.lastPinchPoint = null;
    }
    
    handlePush(side, hand) {
        // Cooldown check
        const now = performance.now();
        if (now - this.pushCooldown < this.PUSH_COOLDOWN_TIME) {
            return;
        }
        
        // Find objects in push range
        const pushRadius = 0.4;
        const pushForce = 5;
        
        const objects = this.physics.getObjectsInRadius(hand.palmCenter, pushRadius);
        
        if (objects.length > 0) {
            this.pushCooldown = now;
            
            for (const { body, distance } of objects) {
                // Calculate push direction and force
                const direction = {
                    x: body.position.x - hand.palmCenter.x,
                    y: body.position.y - hand.palmCenter.y,
                    z: body.position.z - hand.palmCenter.z
                };
                
                // Normalize
                const length = Math.sqrt(direction.x**2 + direction.y**2 + direction.z**2);
                if (length > 0) {
                    direction.x /= length;
                    direction.y /= length;
                    direction.z /= length;
                }
                
                // Add hand velocity component
                if (hand.velocity) {
                    direction.x += hand.velocity.x * 0.5;
                    direction.y += hand.velocity.y * 0.5;
                    direction.z += hand.velocity.z * 0.5;
                }
                
                // Force decreases with distance
                const forceMagnitude = pushForce * (1 - distance / pushRadius);
                
                const force = {
                    x: direction.x * forceMagnitude,
                    y: direction.y * forceMagnitude + 1, // Add slight upward component
                    z: direction.z * forceMagnitude
                };
                
                this.physics.applyImpulse(body, force);
            }
        }
    }
    
    updateHover(side, hand) {
        const state = this.handState[side];
        
        // Don't update hover if grabbing
        if (state.isGrabbing) return;
        
        // Find nearest object
        const point = hand.gesture?.data?.pinchPoint || hand.palmCenter;
        const nearest = this.physics.findNearestObject(point, 0.25);
        
        if (nearest) {
            const newHoverId = nearest.body.userData.id;
            
            if (newHoverId !== state.hoverObjectId) {
                // Clear old highlight
                if (state.hoverObjectId !== null) {
                    this.renderer.clearHighlight();
                }
                
                // Set new highlight
                state.hoverObjectId = newHoverId;
                this.renderer.highlightObject(newHoverId);
            }
        } else if (state.hoverObjectId !== null) {
            this.renderer.clearHighlight();
            state.hoverObjectId = null;
        }
    }
    
    update(deltaTime) {
        // Any per-frame updates needed
        // Currently empty - could add velocity smoothing, etc.
    }
    
    reset() {
        // Release any grabbed objects
        for (const side of ['Left', 'Right']) {
            if (this.handState[side].isGrabbing) {
                this.endGrab(side, null);
            }
            this.handState[side] = this.createHandState();
        }
        
        this.renderer.clearHighlight();
    }
    
    getState() {
        return {
            left: { ...this.handState.Left },
            right: { ...this.handState.Right }
        };
    }
}
