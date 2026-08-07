import Link from "next/link";
import { Button } from "@/components/ui/Button";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--color-background)] text-[var(--color-body)]">
      <div className="text-center space-y-6 max-w-lg p-8 glass-card">
        <h1 className="text-4xl font-bold text-[var(--color-heading)]">
          CodePenguin
        </h1>
        <p className="text-lg text-[var(--color-text-secondary)]">
          Internal Developer Admin Portal
        </p>
        <div className="flex justify-center pt-4">
          <Link href="/dashboard">
            <Button size="lg" className="w-full sm:w-auto">
              Go to Admin Dashboard
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
