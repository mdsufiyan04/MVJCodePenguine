"use client";

import "./globals.css";
import { ResponsiveProvider } from "@/context/ResponsiveProvider";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeProvider";
import { OrgProvider } from "@/context/OrgContext";

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" type="image/png" href="/favicon.png" />
        <title>Code Penguin — Master Code. Ace Assessments.</title>
        <meta
          name="description"
          content="Code Penguin is a modern assessment platform for college students. Practice coding, take timed assessments, and track your progress with instant results."
        />
        <meta
          name="keywords"
          content="coding, assessment, programming, college, code editor, exam"
        />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, maximum-scale=5"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var t = localStorage.getItem('cp-theme');
                  if (t === 'light' || t === 'dark') {
                    document.documentElement.setAttribute('data-theme', t);
                  } else {
                    document.documentElement.setAttribute('data-theme', 'dark');
                    localStorage.setItem('cp-theme', 'dark');
                  }
                } catch(e) {
                  document.documentElement.setAttribute('data-theme', 'dark');
                }
              })();
            `,
          }}
        />
      </head>
      <body>
        <OrgProvider>
          <ThemeProvider>
            <AuthProvider>
              <ResponsiveProvider>{children}</ResponsiveProvider>
            </AuthProvider>
          </ThemeProvider>
        </OrgProvider>
      </body>
    </html>
  );
}

