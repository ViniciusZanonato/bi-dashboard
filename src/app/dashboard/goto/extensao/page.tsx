import { GoToReportPage } from '../GoToReportPage';

export default function GoToExtensaoPage() {
  return (
    <GoToReportPage
      defaultGroup="extensao"
      allowedGroups={['extensao']}
      title="GoTo - Extensao"
      subtitle="Chamadas, medias e produtividade da equipe de Extensao"
      breadcrumb="OPERACAO / GOTO / EXTENSAO"
      sectorLabel="Extensao"
      showSectorBreakdown={false}
    />
  );
}
