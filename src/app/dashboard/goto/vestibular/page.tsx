import { GoToReportPage } from '../GoToReportPage';

export default function GoToVestibularPage() {
  return (
    <GoToReportPage
      defaultGroup="vestibular"
      allowedGroups={['vestibular']}
      title="GoTo - Vestibular"
      subtitle="Chamadas, medias e produtividade da equipe de Vestibular"
      breadcrumb="OPERACAO / GOTO / VESTIBULAR"
      sectorLabel="Vestibular"
      showSectorBreakdown={false}
    />
  );
}
