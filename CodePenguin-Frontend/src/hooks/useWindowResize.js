"use client";

import { useState, useEffect, useCallback } from "react";

// Breakpoints for common laptop/desktop screen sizes
const BREAKPOINTS = {
    sm: 640,    // Small laptops
    md: 768,    // Medium laptops
    lg: 1024,   // Standard laptops
    xl: 1280,   // Large laptops
    "2xl": 1536, // Desktop / wide screens
};

function getBreakpoint(width) {
    if (width < BREAKPOINTS.sm) return "xs";
    if (width < BREAKPOINTS.md) return "sm";
    if (width < BREAKPOINTS.lg) return "md";
    if (width < BREAKPOINTS.xl) return "lg";
    if (width < BREAKPOINTS["2xl"]) return "xl";
    return "2xl";
}

function useWindowResize() {
    const [state, setState] = useState({
        width: 0,
        height: 0,
        breakpoint: "lg",
        isMobile: false,
        isTablet: false,
        isLaptop: false,
        isDesktop: false,
    });

    const handleResize = useCallback(() => {
        const width = window.innerWidth;
        const height = window.innerHeight;

        setState({
            width,
            height,
            breakpoint: getBreakpoint(width),
            isMobile: width < BREAKPOINTS.sm,
            isTablet: width >= BREAKPOINTS.sm && width < BREAKPOINTS.lg,
            isLaptop: width >= BREAKPOINTS.lg && width < BREAKPOINTS["2xl"],
            isDesktop: width >= BREAKPOINTS["2xl"],
        });
    }, []);

    useEffect(() => {
        // Set initial values on mount (client-side only)
        handleResize();

        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, [handleResize]);

    return state;
}

export default useWindowResize;
