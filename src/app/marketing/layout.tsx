import { DataProvider } from '@/contexts/DataContext';
import PinGate from '@/components/ui/PinGate';

export default function MarketingTVLayout({ children }: { children: React.ReactNode }) {
  return (
    <PinGate>
      <DataProvider tvScope="marketing">
        {children}
      </DataProvider>
    </PinGate>
  );
}
