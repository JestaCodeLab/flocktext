import { SmsProviderCard } from '@/components/admin/SmsProviderCard';

export function AdminSmsProviderPage() {
  return (
    <div>
      <div className="mb-6">
        <div className="mb-1 text-[24px] font-extrabold">SMS provider</div>
        <div className="text-sm text-muted-foreground">
          Choose which provider sends every outgoing message, and manage sender ID approval on Arkesel.
        </div>
      </div>
      <div className="sm:max-w-2xl">
        <SmsProviderCard />
      </div>
    </div>
  );
}
