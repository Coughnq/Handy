/**
 * Scene Renderer Module
 * Handles Three.js rendering and visual representation
 */

import * as THREE from 'three';

export class SceneRenderer {
    constructor(canvas, settings = {}) {
        this.canvas = canvas;
        this.settings = settings;
        
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        
        // Object meshes
        this.meshes = new Map();
        this.handMeshes = { Left: null, Right: null };
        
        // Environment
        this.ground = null;
        this.grid = null;
        this.lights = [];
        
        // Visual effects
        this.highlightedObject = null;
        this.grabbedObjects = new Map();
        this.connectionLines = new Map();
        
        // Hand visualization mode
        this.handVisualization = settings.handVisualization || 'spheres';
    }
    
    async initialize() {
        // Create scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x1a1a2e);
        this.scene.fog = new THREE.Fog(0x1a1a2e, 10, 30);
        
        // Create camera
        this.camera = new THREE.PerspectiveCamera(
            60,
            window.innerWidth / window.innerHeight,
            0.1,
            100
        );
        this.camera.position.set(0, 2, 3);
        this.camera.lookAt(0, 0.5, 0);
        
        // Create renderer
        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
            alpha: false
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = this.settings.shadows !== false;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1;
        
        // Create environment
        this.createLighting();
        this.createGround();
        this.createGrid();
        this.createHandVisualization();
        
        // Handle window resize
        window.addEventListener('resize', () => this.handleResize());
        
        console.log('Scene renderer initialized');
    }
    
    createLighting() {
        // Ambient light
        const ambient = new THREE.AmbientLight(0xffffff, 0.4);
        this.scene.add(ambient);
        this.lights.push(ambient);
        
        // Hemisphere light
        const hemisphere = new THREE.HemisphereLight(0x87ceeb, 0x3d3d3d, 0.3);
        this.scene.add(hemisphere);
        this.lights.push(hemisphere);
        
        // Main directional light (sun)
        const directional = new THREE.DirectionalLight(0xffffff, 1);
        directional.position.set(5, 10, 5);
        directional.castShadow = true;
        directional.shadow.mapSize.width = 2048;
        directional.shadow.mapSize.height = 2048;
        directional.shadow.camera.near = 0.5;
        directional.shadow.camera.far = 50;
        directional.shadow.camera.left = -10;
        directional.shadow.camera.right = 10;
        directional.shadow.camera.top = 10;
        directional.shadow.camera.bottom = -10;
        directional.shadow.bias = -0.0001;
        this.scene.add(directional);
        this.lights.push(directional);
        
        // Fill light
        const fill = new THREE.DirectionalLight(0x4488ff, 0.3);
        fill.position.set(-5, 3, -5);
        this.scene.add(fill);
        this.lights.push(fill);
    }
    
    createGround() {
        // Ground plane
        const groundGeometry = new THREE.PlaneGeometry(20, 20);
        const groundMaterial = new THREE.MeshStandardMaterial({
            color: 0x2a2a3e,
            roughness: 0.8,
            metalness: 0.2
        });
        
        this.ground = new THREE.Mesh(groundGeometry, groundMaterial);
        this.ground.rotation.x = -Math.PI / 2;
        this.ground.receiveShadow = true;
        this.scene.add(this.ground);
    }
    
    createGrid() {
        this.grid = new THREE.GridHelper(10, 20, 0x444466, 0x333344);
        this.grid.position.y = 0.001;
        this.scene.add(this.grid);
        
        if (!this.settings.showGrid) {
            this.grid.visible = false;
        }
    }
    
    createHandVisualization() {
        // Create hand visualizations for both hands
        for (const side of ['Left', 'Right']) {
            const handGroup = new THREE.Group();
            handGroup.name = `hand_${side}`;
            handGroup.visible = false;
            
            // Create spheres for key points
            const sphereMaterial = new THREE.MeshStandardMaterial({
                color: side === 'Right' ? 0x667eea : 0x764ba2,
                emissive: side === 'Right' ? 0x334477 : 0x443366,
                roughness: 0.3,
                metalness: 0.5,
                transparent: true,
                opacity: 0.8
            });
            
            // Palm sphere
            const palmSphere = new THREE.Mesh(
                new THREE.SphereGeometry(0.03, 16, 16),
                sphereMaterial
            );
            palmSphere.name = 'palm';
            handGroup.add(palmSphere);
            
            // Fingertip spheres
            const fingertipNames = ['thumb', 'index', 'middle', 'ring', 'pinky'];
            for (const name of fingertipNames) {
                const sphere = new THREE.Mesh(
                    new THREE.SphereGeometry(0.015, 12, 12),
                    sphereMaterial.clone()
                );
                sphere.name = name;
                handGroup.add(sphere);
            }
            
            // Connection lines
            const lineMaterial = new THREE.LineBasicMaterial({
                color: side === 'Right' ? 0x667eea : 0x764ba2,
                transparent: true,
                opacity: 0.5
            });
            
            // Create lines connecting palm to fingertips
            for (const name of fingertipNames) {
                const lineGeometry = new THREE.BufferGeometry();
                lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, 0,0,0], 3));
                const line = new THREE.Line(lineGeometry, lineMaterial);
                line.name = `line_${name}`;
                handGroup.add(line);
            }
            
            this.scene.add(handGroup);
            this.handMeshes[side] = handGroup;
        }
    }
    
    updateHands(handData) {
        // Hide all hands first
        for (const side of ['Left', 'Right']) {
            if (this.handMeshes[side]) {
                this.handMeshes[side].visible = false;
            }
        }
        
        if (this.handVisualization === 'none') return;
        
        for (const hand of handData.hands) {
            const handGroup = this.handMeshes[hand.handedness];
            if (!handGroup) continue;
            
            handGroup.visible = true;
            
            // Update palm position
            const palm = handGroup.getObjectByName('palm');
            if (palm && hand.palmCenter) {
                palm.position.set(
                    hand.palmCenter.x,
                    hand.palmCenter.y,
                    hand.palmCenter.z
                );
            }
            
            // Update fingertips
            const fingertipIndices = {
                thumb: 4,
                index: 8,
                middle: 12,
                ring: 16,
                pinky: 20
            };
            
            for (const [name, index] of Object.entries(fingertipIndices)) {
                const sphere = handGroup.getObjectByName(name);
                const landmark = hand.landmarks[index];
                
                if (sphere && landmark) {
                    sphere.position.set(landmark.x, landmark.y, landmark.z);
                    
                    // Update connection line
                    const line = handGroup.getObjectByName(`line_${name}`);
                    if (line && palm) {
                        const positions = line.geometry.attributes.position.array;
                        positions[0] = palm.position.x;
                        positions[1] = palm.position.y;
                        positions[2] = palm.position.z;
                        positions[3] = landmark.x;
                        positions[4] = landmark.y;
                        positions[5] = landmark.z;
                        line.geometry.attributes.position.needsUpdate = true;
                    }
                }
            }
            
            // Highlight based on gesture
            if (hand.gesture) {
                const isPinching = hand.gesture.type === 'pinch';
                const isGrabbing = hand.gesture.type === 'grab';
                
                // Highlight index and thumb when pinching
                const indexSphere = handGroup.getObjectByName('index');
                const thumbSphere = handGroup.getObjectByName('thumb');
                
                if (indexSphere && thumbSphere) {
                    const pinchColor = isPinching ? 0x00ff88 : (hand.handedness === 'Right' ? 0x667eea : 0x764ba2);
                    indexSphere.material.emissive.setHex(isPinching ? 0x00ff88 : 0x000000);
                    thumbSphere.material.emissive.setHex(isPinching ? 0x00ff88 : 0x000000);
                }
                
                // Highlight palm when grabbing
                if (palm) {
                    palm.material.emissive.setHex(isGrabbing ? 0x00ff88 : 0x334477);
                }
            }
        }
    }
    
    syncWithPhysics(bodies) {
        // Track which IDs we've seen
        const seenIds = new Set();
        
        for (const body of bodies) {
            const id = body.userData.id;
            seenIds.add(id);
            
            let mesh = this.meshes.get(id);
            
            if (!mesh) {
                // Create new mesh for this body
                mesh = this.createMeshForBody(body);
                if (mesh) {
                    this.scene.add(mesh);
                    this.meshes.set(id, mesh);
                }
            }
            
            if (mesh) {
                // Update position and rotation
                mesh.position.set(
                    body.position.x,
                    body.position.y,
                    body.position.z
                );
                mesh.quaternion.set(
                    body.quaternion.x,
                    body.quaternion.y,
                    body.quaternion.z,
                    body.quaternion.w
                );
                
                // Update grabbed state visualization
                const isGrabbed = this.grabbedObjects.has(id);
                if (isGrabbed) {
                    mesh.material.emissive.setHex(0x00ff88);
                    mesh.material.emissiveIntensity = 0.3;
                } else if (this.highlightedObject === id) {
                    mesh.material.emissive.setHex(0xffff00);
                    mesh.material.emissiveIntensity = 0.2;
                } else {
                    mesh.material.emissive.setHex(0x000000);
                    mesh.material.emissiveIntensity = 0;
                }
            }
        }
        
        // Remove meshes for bodies that no longer exist
        for (const [id, mesh] of this.meshes) {
            if (!seenIds.has(id)) {
                this.scene.remove(mesh);
                mesh.geometry.dispose();
                mesh.material.dispose();
                this.meshes.delete(id);
            }
        }
    }
    
    createMeshForBody(body) {
        const userData = body.userData;
        let geometry, material;
        
        // Create material based on physics material
        const baseColor = userData.color || 0x8B4513;
        material = new THREE.MeshStandardMaterial({
            color: baseColor,
            roughness: 0.7,
            metalness: 0.1
        });
        
        // Adjust material based on type
        switch (userData.material) {
            case 'metal':
                material.metalness = 0.8;
                material.roughness = 0.3;
                material.color.setHex(0x888888);
                break;
            case 'rubber':
                material.roughness = 0.9;
                material.metalness = 0;
                break;
            case 'ice':
                material.roughness = 0.1;
                material.metalness = 0.1;
                material.color.setHex(0xaaddff);
                material.transparent = true;
                material.opacity = 0.8;
                break;
        }
        
        // Create geometry based on type
        switch (userData.type) {
            case 'cube':
                const size = userData.size || 0.15;
                geometry = new THREE.BoxGeometry(size * 2, size * 2, size * 2);
                break;
                
            case 'sphere':
                geometry = new THREE.SphereGeometry(userData.radius || 0.1, 32, 32);
                break;
                
            case 'cylinder':
                geometry = new THREE.CylinderGeometry(
                    userData.radius || 0.08,
                    userData.radius || 0.08,
                    userData.height || 0.25,
                    24
                );
                break;
                
            case 'capsule':
                geometry = new THREE.CapsuleGeometry(
                    userData.radius || 0.06,
                    (userData.height || 0.2) - (userData.radius || 0.06) * 2,
                    8,
                    16
                );
                break;
                
            case 'box':
                const dims = userData.dimensions || { x: 0.3, y: 0.05, z: 0.1 };
                geometry = new THREE.BoxGeometry(dims.x * 2, dims.y * 2, dims.z * 2);
                break;
                
            default:
                geometry = new THREE.BoxGeometry(0.2, 0.2, 0.2);
        }
        
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { id: userData.id, type: userData.type };
        
        return mesh;
    }
    
    highlightObject(id) {
        this.highlightedObject = id;
    }
    
    clearHighlight() {
        this.highlightedObject = null;
    }
    
    setGrabbed(id, isGrabbed) {
        if (isGrabbed) {
            this.grabbedObjects.set(id, true);
        } else {
            this.grabbedObjects.delete(id);
        }
    }
    
    clearObjects() {
        for (const [id, mesh] of this.meshes) {
            this.scene.remove(mesh);
            mesh.geometry.dispose();
            mesh.material.dispose();
        }
        this.meshes.clear();
        this.grabbedObjects.clear();
        this.highlightedObject = null;
    }
    
    render() {
        this.renderer.render(this.scene, this.camera);
    }
    
    handleResize() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        
        this.renderer.setSize(width, height);
    }
    
    setShadows(enabled) {
        this.renderer.shadowMap.enabled = enabled;
        
        // Update all meshes
        for (const [id, mesh] of this.meshes) {
            mesh.castShadow = enabled;
            mesh.receiveShadow = enabled;
        }
        
        this.ground.receiveShadow = enabled;
        
        // Need to recompile materials
        this.scene.traverse((object) => {
            if (object.material) {
                object.material.needsUpdate = true;
            }
        });
    }
    
    setGridVisible(visible) {
        if (this.grid) {
            this.grid.visible = visible;
        }
    }
    
    setHandVisualization(mode) {
        this.handVisualization = mode;
        
        // Update visibility
        for (const side of ['Left', 'Right']) {
            if (this.handMeshes[side]) {
                this.handMeshes[side].visible = mode !== 'none';
            }
        }
    }
    
    getCameraPosition() {
        return this.camera.position.clone();
    }
    
    getCameraDirection() {
        const dir = new THREE.Vector3();
        this.camera.getWorldDirection(dir);
        return dir;
    }
}
