/**
 * Physics World Module
 * Handles Cannon.js physics simulation
 */

import * as CANNON from 'cannon-es';

export class PhysicsWorld {
    constructor(settings = {}) {
        this.settings = settings;
        this.world = null;
        this.bodies = [];
        this.bodyMap = new Map(); // ID to body mapping
        this.nextId = 1;
        
        // Materials
        this.materials = {};
        
        // Constraints for grabbing
        this.activeConstraints = new Map();
        
        // Ground
        this.ground = null;
        this.walls = [];
    }
    
    initialize() {
        // Create physics world
        this.world = new CANNON.World({
            gravity: new CANNON.Vec3(0, -this.settings.gravity || -9.82, 0)
        });
        
        // Improve solver
        this.world.solver.iterations = 10;
        this.world.broadphase = new CANNON.SAPBroadphase(this.world);
        this.world.allowSleep = true;
        
        // Create materials
        this.createMaterials();
        
        // Create ground and walls
        this.createEnvironment();
        
        console.log('Physics world initialized');
    }
    
    createMaterials() {
        // Base materials
        this.materials.wood = new CANNON.Material('wood');
        this.materials.metal = new CANNON.Material('metal');
        this.materials.rubber = new CANNON.Material('rubber');
        this.materials.ice = new CANNON.Material('ice');
        this.materials.ground = new CANNON.Material('ground');
        
        // Contact materials (interactions between materials)
        const woodGround = new CANNON.ContactMaterial(
            this.materials.wood,
            this.materials.ground,
            { friction: 0.5, restitution: 0.3 }
        );
        
        const metalGround = new CANNON.ContactMaterial(
            this.materials.metal,
            this.materials.ground,
            { friction: 0.4, restitution: 0.4 }
        );
        
        const rubberGround = new CANNON.ContactMaterial(
            this.materials.rubber,
            this.materials.ground,
            { friction: 0.8, restitution: 0.8 }
        );
        
        const iceGround = new CANNON.ContactMaterial(
            this.materials.ice,
            this.materials.ground,
            { friction: 0.1, restitution: 0.2 }
        );
        
        // Wood-wood contact
        const woodWood = new CANNON.ContactMaterial(
            this.materials.wood,
            this.materials.wood,
            { friction: 0.4, restitution: 0.3 }
        );
        
        // Rubber-rubber contact
        const rubberRubber = new CANNON.ContactMaterial(
            this.materials.rubber,
            this.materials.rubber,
            { friction: 0.9, restitution: 0.7 }
        );
        
        this.world.addContactMaterial(woodGround);
        this.world.addContactMaterial(metalGround);
        this.world.addContactMaterial(rubberGround);
        this.world.addContactMaterial(iceGround);
        this.world.addContactMaterial(woodWood);
        this.world.addContactMaterial(rubberRubber);
    }
    
    createEnvironment() {
        // Ground plane
        const groundShape = new CANNON.Box(new CANNON.Vec3(5, 0.1, 5));
        this.ground = new CANNON.Body({
            mass: 0,
            shape: groundShape,
            position: new CANNON.Vec3(0, -0.1, 0),
            material: this.materials.ground
        });
        this.ground.userData = { type: 'ground', isEnvironment: true };
        this.world.addBody(this.ground);
        
        // Invisible walls (optional - to keep objects in play area)
        const wallThickness = 0.1;
        const wallHeight = 3;
        const playAreaSize = 5;
        
        const createWall = (position, size) => {
            const wall = new CANNON.Body({
                mass: 0,
                shape: new CANNON.Box(new CANNON.Vec3(size.x, size.y, size.z)),
                position: new CANNON.Vec3(position.x, position.y, position.z)
            });
            wall.userData = { type: 'wall', isEnvironment: true };
            wall.collisionFilterGroup = 2;
            this.world.addBody(wall);
            this.walls.push(wall);
            return wall;
        };
        
        // Four walls (can be enabled/disabled)
        // createWall({ x: 0, y: wallHeight/2, z: -playAreaSize }, { x: playAreaSize, y: wallHeight/2, z: wallThickness });
        // createWall({ x: 0, y: wallHeight/2, z: playAreaSize }, { x: playAreaSize, y: wallHeight/2, z: wallThickness });
        // createWall({ x: -playAreaSize, y: wallHeight/2, z: 0 }, { x: wallThickness, y: wallHeight/2, z: playAreaSize });
        // createWall({ x: playAreaSize, y: wallHeight/2, z: 0 }, { x: wallThickness, y: wallHeight/2, z: playAreaSize });
    }
    
    spawnObject(type, position, options = {}) {
        const id = this.nextId++;
        const material = this.materials[options.material] || this.materials.wood;
        
        let shape, mass;
        const objectData = { id, type, material: options.material || 'wood' };
        
        // Size variants
        const sizes = {
            small: 0.5,
            medium: 1.0,
            large: 1.5
        };
        const sizeMultiplier = sizes[options.size] || 1.0;
        
        switch (type) {
            case 'cube':
                const cubeSize = 0.15 * sizeMultiplier;
                shape = new CANNON.Box(new CANNON.Vec3(cubeSize, cubeSize, cubeSize));
                mass = 1 * Math.pow(sizeMultiplier, 3);
                objectData.size = cubeSize;
                objectData.color = options.color || 0x8B4513; // Brown
                break;
                
            case 'sphere':
                const sphereRadius = 0.1 * sizeMultiplier;
                shape = new CANNON.Sphere(sphereRadius);
                mass = 0.5 * Math.pow(sizeMultiplier, 3);
                objectData.radius = sphereRadius;
                objectData.color = options.color || 0xff4444; // Red
                break;
                
            case 'cylinder':
                const cylRadius = 0.08 * sizeMultiplier;
                const cylHeight = 0.25 * sizeMultiplier;
                shape = new CANNON.Cylinder(cylRadius, cylRadius, cylHeight, 12);
                mass = 1.5 * Math.pow(sizeMultiplier, 3);
                objectData.radius = cylRadius;
                objectData.height = cylHeight;
                objectData.color = options.color || 0x888888; // Gray
                break;
                
            case 'capsule':
                // Approximate with cylinder + spheres
                const capRadius = 0.06 * sizeMultiplier;
                const capHeight = 0.2 * sizeMultiplier;
                shape = new CANNON.Cylinder(capRadius, capRadius, capHeight, 12);
                mass = 1 * Math.pow(sizeMultiplier, 3);
                objectData.radius = capRadius;
                objectData.height = capHeight;
                objectData.color = options.color || 0x44ff44; // Green
                break;
                
            case 'box':
                // Plank/elongated box
                const boxX = 0.3 * sizeMultiplier;
                const boxY = 0.05 * sizeMultiplier;
                const boxZ = 0.1 * sizeMultiplier;
                shape = new CANNON.Box(new CANNON.Vec3(boxX, boxY, boxZ));
                mass = 1.5 * Math.pow(sizeMultiplier, 3);
                objectData.dimensions = { x: boxX, y: boxY, z: boxZ };
                objectData.color = options.color || 0xDEB887; // BurlyWood
                break;
                
            default:
                console.warn('Unknown object type:', type);
                return null;
        }
        
        // Apply material-specific mass multipliers
        if (options.material === 'metal') {
            mass *= 2;
        } else if (options.material === 'rubber') {
            mass *= 0.8;
        }
        
        const body = new CANNON.Body({
            mass,
            shape,
            position: new CANNON.Vec3(position.x, position.y, position.z),
            material,
            linearDamping: 0.3,
            angularDamping: 0.3
        });
        
        body.userData = objectData;
        
        // Enable sleeping
        body.sleepSpeedLimit = 0.2;
        body.sleepTimeLimit = 1;
        
        this.world.addBody(body);
        this.bodies.push(body);
        this.bodyMap.set(id, body);
        
        return id;
    }
    
    removeObject(id) {
        const body = this.bodyMap.get(id);
        if (body) {
            this.world.removeBody(body);
            this.bodies = this.bodies.filter(b => b !== body);
            this.bodyMap.delete(id);
            return true;
        }
        return false;
    }
    
    clearAllObjects() {
        // Remove all non-environment bodies
        for (const body of [...this.bodies]) {
            if (!body.userData?.isEnvironment) {
                this.world.removeBody(body);
            }
        }
        this.bodies = this.bodies.filter(b => b.userData?.isEnvironment);
        this.bodyMap.clear();
    }
    
    step(deltaTime) {
        // Fixed timestep for stability
        const fixedStep = 1 / 60;
        const maxSubSteps = 3;
        
        this.world.step(fixedStep, deltaTime, maxSubSteps);
    }
    
    getBodies() {
        return this.bodies.filter(b => !b.userData?.isEnvironment);
    }
    
    getBody(id) {
        return this.bodyMap.get(id);
    }
    
    getObjectCount() {
        return this.bodies.filter(b => !b.userData?.isEnvironment).length;
    }
    
    setGravity(value) {
        this.world.gravity.set(0, -value, 0);
    }
    
    // Grab mechanics
    grabObject(body, handPosition) {
        // Wake up the body
        body.wakeUp();
        
        // Create a constraint to hold the object
        const handBody = new CANNON.Body({ mass: 0 });
        handBody.position.set(handPosition.x, handPosition.y, handPosition.z);
        handBody.userData = { type: 'hand', isTemporary: true };
        this.world.addBody(handBody);
        
        const constraint = new CANNON.PointToPointConstraint(
            body,
            new CANNON.Vec3(0, 0, 0),
            handBody,
            new CANNON.Vec3(0, 0, 0),
            100 // Force limit
        );
        
        this.world.addConstraint(constraint);
        
        const grabData = {
            constraint,
            handBody,
            objectBody: body,
            startPosition: { ...handPosition },
            velocityBuffer: []
        };
        
        this.activeConstraints.set(body.userData.id, grabData);
        
        return grabData;
    }
    
    updateGrab(id, handPosition) {
        const grabData = this.activeConstraints.get(id);
        if (!grabData) return;
        
        // Move hand body
        grabData.handBody.position.set(
            handPosition.x,
            handPosition.y,
            handPosition.z
        );
        
        // Track velocity for throwing
        grabData.velocityBuffer.push({ ...handPosition, time: performance.now() });
        if (grabData.velocityBuffer.length > 10) {
            grabData.velocityBuffer.shift();
        }
    }
    
    releaseObject(id, throwVelocity = null) {
        const grabData = this.activeConstraints.get(id);
        if (!grabData) return;
        
        // Calculate throw velocity from buffer if not provided
        if (!throwVelocity && grabData.velocityBuffer.length >= 2) {
            const buffer = grabData.velocityBuffer;
            const latest = buffer[buffer.length - 1];
            const oldest = buffer[0];
            const dt = (latest.time - oldest.time) / 1000;
            
            if (dt > 0) {
                throwVelocity = {
                    x: (latest.x - oldest.x) / dt,
                    y: (latest.y - oldest.y) / dt,
                    z: (latest.z - oldest.z) / dt
                };
            }
        }
        
        // Remove constraint
        this.world.removeConstraint(grabData.constraint);
        this.world.removeBody(grabData.handBody);
        
        // Apply throw velocity
        if (throwVelocity) {
            const throwPower = this.settings.throwPower || 2.0;
            const maxSpeed = 10; // Clamp maximum throw speed
            
            let vx = throwVelocity.x * throwPower;
            let vy = throwVelocity.y * throwPower;
            let vz = throwVelocity.z * throwPower;
            
            // Clamp
            const speed = Math.sqrt(vx*vx + vy*vy + vz*vz);
            if (speed > maxSpeed) {
                const scale = maxSpeed / speed;
                vx *= scale;
                vy *= scale;
                vz *= scale;
            }
            
            grabData.objectBody.velocity.set(vx, vy, vz);
        }
        
        grabData.objectBody.wakeUp();
        
        this.activeConstraints.delete(id);
    }
    
    applyForce(body, force, point = null) {
        body.wakeUp();
        
        const forceVec = new CANNON.Vec3(force.x, force.y, force.z);
        
        if (point) {
            const pointVec = new CANNON.Vec3(point.x, point.y, point.z);
            body.applyForce(forceVec, pointVec);
        } else {
            body.applyForce(forceVec, body.position);
        }
    }
    
    applyImpulse(body, impulse, point = null) {
        body.wakeUp();
        
        const impulseVec = new CANNON.Vec3(impulse.x, impulse.y, impulse.z);
        
        if (point) {
            const pointVec = new CANNON.Vec3(point.x, point.y, point.z);
            body.applyImpulse(impulseVec, pointVec);
        } else {
            body.applyImpulse(impulseVec, body.position);
        }
    }
    
    raycast(from, direction, maxDistance = 10) {
        const ray = new CANNON.Ray(
            new CANNON.Vec3(from.x, from.y, from.z),
            new CANNON.Vec3(
                from.x + direction.x * maxDistance,
                from.y + direction.y * maxDistance,
                from.z + direction.z * maxDistance
            )
        );
        
        ray.mode = CANNON.Ray.CLOSEST;
        ray.skipBackfaces = true;
        
        const result = new CANNON.RaycastResult();
        ray.intersectWorld(this.world, result);
        
        if (result.hasHit && !result.body.userData?.isEnvironment) {
            return {
                body: result.body,
                point: {
                    x: result.hitPointWorld.x,
                    y: result.hitPointWorld.y,
                    z: result.hitPointWorld.z
                },
                distance: result.distance
            };
        }
        
        return null;
    }
    
    findNearestObject(position, maxDistance = 0.3) {
        let nearest = null;
        let nearestDistance = maxDistance;
        
        for (const body of this.bodies) {
            if (body.userData?.isEnvironment) continue;
            
            const dx = body.position.x - position.x;
            const dy = body.position.y - position.y;
            const dz = body.position.z - position.z;
            const distance = Math.sqrt(dx*dx + dy*dy + dz*dz);
            
            if (distance < nearestDistance) {
                nearest = body;
                nearestDistance = distance;
            }
        }
        
        return nearest ? { body: nearest, distance: nearestDistance } : null;
    }
    
    getObjectsInRadius(position, radius) {
        const objects = [];
        
        for (const body of this.bodies) {
            if (body.userData?.isEnvironment) continue;
            
            const dx = body.position.x - position.x;
            const dy = body.position.y - position.y;
            const dz = body.position.z - position.z;
            const distance = Math.sqrt(dx*dx + dy*dy + dz*dz);
            
            if (distance < radius) {
                objects.push({ body, distance });
            }
        }
        
        return objects.sort((a, b) => a.distance - b.distance);
    }
    
    isGrabbed(id) {
        return this.activeConstraints.has(id);
    }
    
    getSceneData() {
        return this.bodies
            .filter(b => !b.userData?.isEnvironment)
            .map(body => ({
                type: body.userData.type,
                position: {
                    x: body.position.x,
                    y: body.position.y,
                    z: body.position.z
                },
                rotation: {
                    x: body.quaternion.x,
                    y: body.quaternion.y,
                    z: body.quaternion.z,
                    w: body.quaternion.w
                },
                velocity: {
                    x: body.velocity.x,
                    y: body.velocity.y,
                    z: body.velocity.z
                },
                material: body.userData.material,
                color: body.userData.color,
                size: body.userData.size,
                radius: body.userData.radius,
                height: body.userData.height,
                dimensions: body.userData.dimensions
            }));
    }
    
    loadSceneData(data) {
        this.clearAllObjects();
        
        for (const obj of data) {
            this.spawnObject(obj.type, obj.position, {
                material: obj.material,
                color: obj.color,
                size: obj.size ? 'custom' : undefined
            });
        }
    }
}
