"use client";

import { createContext, useContext } from "react";
import useWindowResize from "@/hooks/useWindowResize";

const ResponsiveContext = createContext({
    width: 0,
    height: 0,
    breakpoint: "lg",
    isMobile: false,
    isTablet: false,
    isLaptop: false,
    isDesktop: false,
});

export function ResponsiveProvider({ children }) {
    const screen = useWindowResize();
    return (
        <ResponsiveContext.Provider value={screen}>
            {children}
        </ResponsiveContext.Provider>
    );
}

export function useResponsive() {
    return useContext(ResponsiveContext);
}
