import PremiumInviteCard from './PremiumInviteCard';
import BasicInviteCard from './BasicInviteCard';
import type { PremiumDesign } from '../types/design';

interface DesignPreviewProps {
  design: PremiumDesign;
  event: {
    title: string;
    date: string;
    type: string;
    time?: string;
    venueName?: string;
    address?: string;
    dressCode?: string;
    giftRegistry?: string;
    welcomeMessage?: string;
    coverImageUrl?: string;
  };
  isPremium?: boolean;
  guestName?: string;
}

export default function DesignPreview({
  design,
  event,
  isPremium = true,
  guestName = 'Invitado',
}: DesignPreviewProps) {
  if (!isPremium) {
    return (
      <div className="flex items-center justify-center p-4 bg-gradient-to-br from-zinc-50 to-zinc-100 rounded-xl min-h-96">
        <BasicInviteCard
          title={event.title || 'Tu Evento'}
          date={event.date}
          type={event.type}
          time={event.time}
          venueName={event.venueName}
          address={event.address}
          dressCode={event.dressCode}
          giftRegistry={event.giftRegistry}
          welcomeMessage={event.welcomeMessage}
          coverImageUrl={event.coverImageUrl}
          guestName={guestName}
        />
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center p-4 bg-gradient-to-br from-zinc-900 to-zinc-950 rounded-xl min-h-96">
      {design.ready ? (
        <PremiumInviteCard
          design={design}
          event={{
            title: event.title || 'Tu Evento',
            date: event.date,
            type: event.type,
            time: event.time,
            venueName: event.venueName,
            address: event.address,
            dressCode: event.dressCode,
            giftRegistry: event.giftRegistry,
            welcomeMessage: event.welcomeMessage,
            coverImageUrl: event.coverImageUrl,
          }}
          guestName={guestName}
        />
      ) : (
        <div className="text-center text-zinc-400 py-12">
          <p className="text-sm">Selecciona un estilo y paleta para ver la vista previa</p>
        </div>
      )}
    </div>
  );
}
