import Link from "next/link";
import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-primary">
        <WifiOff className="h-7 w-7" />
      </div>
      <h1 className="text-2xl font-bold">You are offline</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        Please reconnect to the internet to check live donation statuses, alerts,
        and OTP verifications.
      </p>
      <Link href="/" className="mt-6">
        <Button>Try again</Button>
      </Link>
    </div>
  );
}
