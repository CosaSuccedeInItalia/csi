import { SERVICE_NAME, type HealthResponse } from '@csi/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { HealthStatus } from './health-status';

function health(overrides: Partial<HealthResponse> = {}): HealthResponse {
  return {
    status: 'ok',
    service: SERVICE_NAME,
    version: '0.1.0',
    timestamp: '2026-11-28T20:00:00.000Z',
    checks: { database: 'ok' },
    ...overrides,
  };
}

describe('HealthStatus', () => {
  it('mostra operativo, versione, orario e database quando lo stato è ok', () => {
    render(<HealthStatus result={{ state: 'ok', health: health() }} />);

    expect(screen.getByRole('heading', { name: 'Operativo' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Il servizio dati risponde.');
    expect(screen.getByText('0.1.0')).toBeInTheDocument();
    expect(screen.getByText('Disponibile')).toBeInTheDocument();

    const time = screen.getByText(/2026/);
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('dateTime', '2026-11-28T20:00:00.000Z');
    expect(time).toHaveTextContent('novembre');
    expect(time).toHaveTextContent('21:00');
  });

  it('mostra errore e database non disponibile', () => {
    render(
      <HealthStatus
        result={{
          state: 'error',
          health: health({ status: 'error', checks: { database: 'error' } }),
        }}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Errore' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('segnala un problema');
    expect(screen.getByText('Non disponibile')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Non raggiungibile' })).not.toBeInTheDocument();
  });

  it('mostra non raggiungibile senza versione né orario', () => {
    render(<HealthStatus result={{ state: 'unreachable', reason: 'network' }} />);

    expect(screen.getByRole('heading', { name: 'Non raggiungibile' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Il servizio dati non è raggiungibile.');
    expect(screen.queryByText('Versione')).not.toBeInTheDocument();
    expect(screen.queryByText('Ultimo controllo')).not.toBeInTheDocument();
    expect(screen.queryByText('0.1.0')).not.toBeInTheDocument();
  });
});
