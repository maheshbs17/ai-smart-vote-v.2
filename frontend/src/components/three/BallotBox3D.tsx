import { Suspense, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, RoundedBox } from "@react-three/drei";
import type { Group, Mesh } from "three";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { Logo } from "../ui/Logo";

function ChampagneMetalMaterial() {
  return (
    <meshPhysicalMaterial
      color="#C5A572"
      metalness={0.9}
      roughness={0.24}
      clearcoat={0.25}
      clearcoatRoughness={0.2}
      emissive="#C5A572"
      emissiveIntensity={0.45}
    />
  );
}

function BallotBoxMesh() {
  const groupRef = useRef<Group>(null);
  const ballotRef = useRef<Mesh>(null);
  const ringRef = useRef<Mesh>(null);

  useFrame(({ clock, pointer }) => {
    const t = clock.getElapsedTime();
    if (groupRef.current) {
      groupRef.current.rotation.y = Math.sin(t * 0.35) * 0.25 + pointer.x * 0.35;
      groupRef.current.rotation.x = 0.12 - pointer.y * 0.15;
    }
    if (ballotRef.current) {
      ballotRef.current.position.y = 0.92 + Math.sin(t * 1.4) * 0.1;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.25;
    }
  });

  return (
    <Float speed={1.5} rotationIntensity={0.2} floatIntensity={0.35}>
      <group ref={groupRef}>
        {/* Main Dark Olive Ballot Box */}
        <RoundedBox args={[2.1, 1.65, 1.5]} radius={0.14} smoothness={4} position={[0, -0.15, 0]}>
          <meshStandardMaterial color="#424B35" roughness={0.42} metalness={0.08} />
        </RoundedBox>

        {/* Top Ivory Collar */}
        <RoundedBox args={[2.22, 0.18, 1.62]} radius={0.06} smoothness={3} position={[0, 0.65, 0]}>
          <meshStandardMaterial color="#F8F5ED" roughness={0.35} />
        </RoundedBox>

        {/* Champagne-gold trim along the lid */}
        <mesh position={[0, 0.72, 0.79]}>
          <boxGeometry args={[2.04, 0.018, 0.025]} />
          <ChampagneMetalMaterial />
        </mesh>
        <mesh position={[0, 0.72, -0.79]}>
          <boxGeometry args={[2.04, 0.018, 0.025]} />
          <ChampagneMetalMaterial />
        </mesh>
        <mesh position={[1.09, 0.72, 0]}>
          <boxGeometry args={[0.025, 0.018, 1.4]} />
          <ChampagneMetalMaterial />
        </mesh>
        <mesh position={[-1.09, 0.72, 0]}>
          <boxGeometry args={[0.025, 0.018, 1.4]} />
          <ChampagneMetalMaterial />
        </mesh>

        {/* Ballot Slot */}
        <mesh position={[0, 0.75, 0]}>
          <boxGeometry args={[1.05, 0.06, 0.16]} />
          <meshStandardMaterial color="#252B1D" roughness={0.8} />
        </mesh>

        {/* Entering Ballot Card */}
        <RoundedBox
          ref={ballotRef}
          args={[0.85, 0.85, 0.06]}
          radius={0.03}
          smoothness={2}
          position={[0, 0.95, 0]}
        >
          <meshStandardMaterial color="#FFFFFF" roughness={0.3} />
        </RoundedBox>

        {/* Terracotta Seal Emblem on Front */}
        <mesh position={[0, -0.1, 0.77]}>
          <cylinderGeometry args={[0.26, 0.26, 0.06, 32]} />
          <meshStandardMaterial color="#B85E43" roughness={0.35} metalness={0.1} />
        </mesh>
        <mesh position={[-0.055, -0.12, 0.812]} rotation={[0, 0, -0.72]}>
          <boxGeometry args={[0.065, 0.16, 0.018]} />
          <ChampagneMetalMaterial />
        </mesh>
        <mesh position={[0.035, -0.075, 0.812]} rotation={[0, 0, 0.72]}>
          <boxGeometry args={[0.065, 0.24, 0.018]} />
          <ChampagneMetalMaterial />
        </mesh>

        {/* Biometric Orbital Ring */}
        <mesh ref={ringRef} position={[0, 0.45, 0]} rotation={[Math.PI / 2.4, 0.2, 0]}>
          <torusGeometry args={[1.65, 0.025, 16, 64]} />
          <ChampagneMetalMaterial />
        </mesh>
      </group>
    </Float>
  );
}

function StaticFallback() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center rounded-4xl border border-soft-border bg-gradient-to-br from-ivory via-white to-lavender-grey/50 p-8 text-center">
      <Logo variant="mark" className="scale-150" />
      <p className="mt-6 font-heading text-sm font-semibold text-dark-olive">
        Verifiable Digital Ballot Architecture
      </p>
      <p className="mt-1 text-xs text-dark-olive/70">
        Identity-separated ballot storage · Academic prototype
      </p>
    </div>
  );
}

export function BallotBox3D({ className = "h-[360px] w-full sm:h-[420px]" }: { className?: string }) {
  const reducedMotion = useReducedMotion();
  const [webglError, setWebglError] = useState(false);

  if (reducedMotion || webglError) {
    return (
      <div className={className}>
        <StaticFallback />
      </div>
    );
  }

  return (
    <div
      aria-label="Interactive 3D ballot box illustration"
      className={`relative overflow-hidden rounded-4xl border border-soft-border bg-gradient-to-br from-terracotta-soft/60 via-ivory to-lavender-grey/60 ${className}`}
      role="img"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full border border-gold-subtle opacity-70" />
        <div className="absolute left-1/2 top-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full border border-gold-subtle opacity-50" />
        <div className="absolute left-1/2 top-1/2 h-[22rem] w-[22rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-gold-border opacity-30" />
        <div className="absolute inset-x-10 top-1/2 h-px bg-gold-subtle" />
        <div className="absolute bottom-12 left-1/4 h-px w-1/2 bg-gold-subtle" />
      </div>
      <div className="absolute inset-0 z-10">
        <Suspense fallback={<StaticFallback />}>
          <Canvas
            camera={{ position: [0, 0.6, 4.4], fov: 40 }}
            dpr={[1, 1.5]}
            onCreated={({ gl }) => {
              if (!gl) setWebglError(true);
            }}
          >
            <ambientLight intensity={0.85} />
            <directionalLight position={[4, 6, 5]} intensity={1.15} color="#FFF9F0" />
            <directionalLight position={[-4, -2, -3]} intensity={0.45} color="#DAD6E2" />
            <pointLight position={[-2, 2.5, 3.5]} intensity={1.1} color="#FFF9F0" distance={8} />
            <BallotBoxMesh />
          </Canvas>
        </Suspense>
      </div>
    </div>
  );
}
