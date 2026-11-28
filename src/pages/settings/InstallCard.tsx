"use client";
import { CheckCircle2, Smartphone } from "lucide-react";
import { promptInstall, usePWA } from "@/lib/pwa";
import { Button, Card, CardHeader } from "@/components/ui";
import { IOSInstallSteps } from "@/components/layout/InstallAndSync";

export function InstallCard() {
  const { canPrompt, installed, ios } = usePWA();
  return (
    <Card className="pb-5">
      <CardHeader title="Install the app" description="Use WordWise like a normal app: its own icon, full screen, and it opens offline." icon={<Smartphone className="h-5 w-5" />} />
      <div className="px-5 pt-4 text-sm">
        {installed ? (
          <p className="flex items-center gap-2 text-success"><CheckCircle2 className="h-4 w-4" /> WordWise is installed on this device.</p>
        ) : canPrompt ? (
          <Button onClick={promptInstall}>Install WordWise</Button>
        ) : ios ? (
          <IOSInstallSteps />
        ) : (
          <div className="space-y-1.5 text-muted">
            <p><span className="font-medium text-ink">Chrome or Edge (computer):</span> click the install icon at the right end of the address bar.</p>
            <p><span className="font-medium text-ink">Chrome (Android):</span> open the ⋮ menu and tap Install app or Add to Home screen.</p>
            <p><span className="font-medium text-ink">Safari (iPhone/iPad):</span> Share button, then Add to Home Screen.</p>
            <p className="text-xs">Installing needs the site to be opened over https, for example your GitHub Pages address.</p>
          </div>
        )}
      </div>
    </Card>
  );
}
