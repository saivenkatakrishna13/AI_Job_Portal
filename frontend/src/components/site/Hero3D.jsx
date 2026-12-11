/* eslint-disable react/no-unknown-property -- React Three Fiber JSX intrinsics */
import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";

/*
  Signature 3D hero: two clusters of glowing nodes (candidates and jobs)
  joined by an arcing particle bridge with light pulses travelling across.

  Performance and safety:
  - The whole scene is lazy-loaded by HeroSection, so three.js stays out of
    the entry chunk.
  - Pixel ratio is capped at 1.5.
  - It pauses when off screen or when the tab is hidden.
  - No WebGL, a small screen or reduced motion all get a static gradient.
*/

const webglAvailable = () => {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
};

function useScenePaused(containerRef) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const node = containerRef.current;
    let visible = true;

    const sync = () => {
      const hidden = document.visibilityState === "hidden";
      setPaused(hidden || !visible);
    };

    let observer;
    if (node && "IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        ([entry]) => {
          visible = entry.isIntersecting;
          sync();
        },
        { threshold: 0.05 }
      );
      observer.observe(node);
    }

    document.addEventListener("visibilitychange", sync);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [containerRef]);

  return paused;
}

const Cluster = ({ center, color, count = 46, spread = 2.4, seed = 0 }) => {
  const positions = useMemo(() => {
    const array = new Float32Array(count * 3);
    let s = seed * 7 + 1;
    const rand = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    for (let i = 0; i < count; i += 1) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const r = spread * Math.cbrt(rand());
      array[i * 3] = center[0] + r * Math.sin(phi) * Math.cos(theta);
      array[i * 3 + 1] = center[1] + r * Math.sin(phi) * Math.sin(theta) * 0.8;
      array[i * 3 + 2] = center[2] + r * Math.cos(phi) * 0.6;
    }
    return array;
  }, [center, count, spread, seed]);

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.075}
        color={color}
        transparent
        opacity={0.9}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
};

const curveFor = (a, b) => {
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  mid.y += 2.4;
  return new THREE.QuadraticBezierCurve3(a, mid, b);
};

const Bridge = ({ dark }) => {
  const from = useMemo(() => new THREE.Vector3(-3.1, -0.4, 0), []);
  const to = useMemo(() => new THREE.Vector3(3.1, -0.4, 0), []);
  const curve = useMemo(() => curveFor(from, to), [from, to]);

  const line = useMemo(() => {
    const points = curve.getPoints(120);
    const array = new Float32Array(points.length * 3);
    points.forEach((point, index) => {
      array[index * 3] = point.x;
      array[index * 3 + 1] = point.y;
      array[index * 3 + 2] = point.z;
    });
    return array;
  }, [curve]);

  const pulseRefs = useRef([]);
  const pulseCount = 6;

  useFrame((state) => {
    const time = state.clock.elapsedTime;
    pulseRefs.current.forEach((mesh, index) => {
      if (!mesh) return;
      const t = ((time * 0.12 + index / pulseCount) % 1 + 1) % 1;
      const point = curve.getPoint(t);
      mesh.position.copy(point);
      const glow = 0.5 + 0.5 * Math.sin(time * 3 + index);
      mesh.scale.setScalar(0.06 + glow * 0.05);
    });
  });

  return (
    <group>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[line, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={0.045}
          color={dark ? "#8b5cf6" : "#4f7cff"}
          transparent
          opacity={0.55}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          sizeAttenuation
        />
      </points>
      {Array.from({ length: pulseCount }).map((_, index) => (
        <mesh
          key={index}
          ref={(node) => {
            pulseRefs.current[index] = node;
          }}
        >
          <sphereGeometry args={[1, 12, 12]} />
          <meshBasicMaterial
            color={index % 2 === 0 ? "#a5b4ff" : "#c4b5fd"}
            transparent
            opacity={0.9}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
};

const Rig = ({ dark, reduced }) => {
  const group = useRef(null);
  const { pointer } = useThree();
  const scroll = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      scroll.current = Math.min(window.scrollY / 600, 1);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useFrame((state, delta) => {
    if (!group.current) return;
    const targetX = reduced ? 0 : pointer.y * 0.16;
    const targetY = reduced ? 0 : pointer.x * 0.22;
    const damp = Math.min(delta * 2.2, 1);
    group.current.rotation.x += (targetX - group.current.rotation.x) * damp;
    group.current.rotation.y += (targetY - group.current.rotation.y) * damp;
    group.current.position.y = -scroll.current * 0.9;
    if (!reduced) {
      group.current.position.x = Math.sin(state.clock.elapsedTime * 0.25) * 0.08;
    }
  });

  return (
    <group ref={group}>
      <Cluster center={[-3.1, -0.4, 0]} color={dark ? "#5b86ff" : "#3b63e0"} seed={3} />
      <Cluster center={[3.1, -0.4, 0]} color={dark ? "#a78bfa" : "#8b5cf6"} seed={9} />
      <Cluster center={[-3.1, -0.4, 0]} color="#93c5fd" count={14} spread={0.9} seed={11} />
      <Cluster center={[3.1, -0.4, 0]} color="#e9d5ff" count={14} spread={0.9} seed={5} />
      <Bridge dark={dark} />
    </group>
  );
};

const Scene = ({ dark, reduced, paused }) => (
  <Canvas
    dpr={[1, 1.5]}
    camera={{ position: [0, 0.4, 8.6], fov: 46 }}
    frameloop={paused ? "never" : "always"}
    gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
  >
    <ambientLight intensity={0.6} />
    <Suspense fallback={null}>
      <Rig dark={dark} reduced={reduced} />
    </Suspense>
  </Canvas>
);

/* Static gradient fallback: same two-cluster bridge idea, zero WebGL. */
export const Hero3DFallback = ({ className = "" }) => (
  <div
    aria-hidden="true"
    className={`relative h-full w-full overflow-hidden ${className}`}
  >
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_40%,rgba(79,124,255,0.35),transparent_55%),radial-gradient(circle_at_80%_55%,rgba(139,92,246,0.35),transparent_55%)]" />
    <svg
      viewBox="0 0 600 320"
      className="absolute inset-0 h-full w-full"
      fill="none"
    >
      <path
        d="M90 190 Q 300 40 510 190"
        stroke="url(#bridgeGradient)"
        strokeWidth="2"
        strokeDasharray="4 8"
      />
      <defs>
        <linearGradient id="bridgeGradient" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#4f7cff" />
          <stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      {[
        [90, 190], [70, 165], [110, 160], [80, 215], [120, 210], [60, 190],
        [510, 190], [530, 165], [490, 160], [520, 215], [480, 210], [540, 190],
      ].map(([cx, cy], index) => (
        <circle
          key={index}
          cx={cx}
          cy={cy}
          r={index % 3 === 0 ? 4 : 2.5}
          fill={index < 6 ? "#4f7cff" : "#8b5cf6"}
          opacity={0.85}
        />
      ))}
    </svg>
  </div>
);

const Hero3D = ({ dark = true, className = "" }) => {
  const containerRef = useRef(null);
  const paused = useScenePaused(containerRef);
  const [supported, setSupported] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [small, setSmall] = useState(false);

  useEffect(() => {
    setSupported(webglAvailable());
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const width = window.matchMedia("(max-width: 640px)");
    const sync = () => {
      setReduced(motion.matches);
      setSmall(width.matches);
    };
    sync();
    motion.addEventListener?.("change", sync);
    width.addEventListener?.("change", sync);
    return () => {
      motion.removeEventListener?.("change", sync);
      width.removeEventListener?.("change", sync);
    };
  }, []);

  const useFallback = !supported || reduced || small;

  return (
    <div ref={containerRef} className={`h-full w-full ${className}`}>
      {useFallback ? (
        <Hero3DFallback />
      ) : (
        <Scene dark={dark} reduced={reduced} paused={paused} />
      )}
    </div>
  );
};

export default React.memo(Hero3D);
