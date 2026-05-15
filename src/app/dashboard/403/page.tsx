export default function DashboardForbiddenPage() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        background: 'var(--bg-0)',
      }}
    >
      <section
        className="panel"
        style={{
          width: '100%',
          maxWidth: 520,
          padding: 32,
          textAlign: 'center',
        }}
      >
        <p
          style={{
            fontSize: 11,
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            color: 'var(--ink-3)',
            fontWeight: 800,
          }}
        >
          Acesso negado
        </p>
        <h1 style={{ marginTop: 12, fontSize: 28, fontWeight: 900, color: 'var(--ink-0)' }}>
          Você não tem permissão para este dashboard.
        </h1>
        <p style={{ marginTop: 12, color: 'var(--ink-2)', lineHeight: 1.6 }}>
          Se este acesso deveria existir, revise suas permissões em configurações ou peça ajuste a um gestor.
        </p>
      </section>
    </div>
  );
}
