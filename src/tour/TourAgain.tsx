/** Starts the tour again, on the Help page. */
import { Compass } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { Button } from "../components/ui";
import { setTourOpen } from "./state";

export function TourAgain({ className }: { className?: string }) {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <Button variant="secondary" className={className} onClick={() => setTourOpen(true)}>
      <Compass className="h-4 w-4" aria-hidden /> Show me around
    </Button>
  );
}
