"use client";

import React, { useRef, useState } from "react";

interface FoilTiltCardProps {
  children: React.ReactNode;
  className?: string;
  foilColor?: "gold" | "emerald" | "silver";
  maxTilt?: number;
}

export default function FoilTiltCard({
  children,
  className = "",
  foilColor = "gold",
  maxTilt = 6,
}: FoilTiltCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, glowX: 50, glowY: 50, active: false });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;

    const rotateY = (x - 0.5) * (maxTilt * 2);
    const rotateX = (0.5 - y) * (maxTilt * 2);

    setTilt({
      rotateX: Number(rotateX.toFixed(2)),
      rotateY: Number(rotateY.toFixed(2)),
      glowX: Math.round(x * 100),
      glowY: Math.round(y * 100),
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rotateX: 0, rotateY: 0, glowX: 50, glowY: 50, active: false });
  };

  const spotlightGradient =
    foilColor === "emerald"
      ? `radial-gradient(circle 320px at ${tilt.glowX}% ${tilt.glowY}%, rgba(16, 185, 129, 0.22), rgba(212, 175, 55, 0.12) 45%, transparent 75%)`
      : foilColor === "silver"
      ? `radial-gradient(circle 320px at ${tilt.glowX}% ${tilt.glowY}%, rgba(255, 255, 255, 0.22), rgba(148, 163, 184, 0.12) 45%, transparent 75%)`
      : `radial-gradient(circle 340px at ${tilt.glowX}% ${tilt.glowY}%, rgba(243, 227, 190, 0.26), rgba(212, 175, 55, 0.14) 40%, transparent 75%)`;

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: `perspective(1100px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) scale3d(${
          tilt.active ? 1.012 : 1
        }, ${tilt.active ? 1.012 : 1}, 1)`,
        transition: tilt.active
          ? "transform 0.12s ease-out, box-shadow 0.25s ease"
          : "transform 0.55s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.5s ease",
        transformStyle: "preserve-3d",
      }}
      className={`relative will-change-transform ${className}`}
    >
      {/* Dynamic Metallic Foil Spotlight */}
      <div
        aria-hidden="true"
        style={{
          background: spotlightGradient,
          opacity: tilt.active ? 1 : 0,
          transition: "opacity 0.3s ease",
        }}
        className="pointer-events-none absolute inset-0 rounded-[inherit] z-20 mix-blend-screen"
      />

      {/* Subtle Diagonal Metallic Sheen Line */}
      <div
        aria-hidden="true"
        style={{
          backgroundImage: `linear-gradient(115deg, transparent 30%, rgba(255,255,255,${
            tilt.active ? "0.14" : "0.04"
          }) 48%, rgba(212,175,55,${tilt.active ? "0.18" : "0.05"}) 52%, transparent 70%)`,
          backgroundSize: "220% 220%",
          backgroundPosition: `${tilt.glowX}% ${tilt.glowY}%`,
          transition: "background-position 0.15s ease-out, opacity 0.3s ease",
        }}
        className="pointer-events-none absolute inset-0 rounded-[inherit] z-20"
      />

      {children}
    </div>
  );
}
