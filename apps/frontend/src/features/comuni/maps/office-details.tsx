import { formatProvenanceDate } from '@/features/comuni/provenance-note';
import Link from 'next/link';

import type {
  HostMunicipalityReference,
  Office,
  OfficeContact,
  OfficeLocation,
  OfficeProvenance,
} from './map-data';

type OfficeDetails = NonNullable<Office['details']>;

function scheduleForDisplay(schedule: string) {
  return schedule.replace(/\s+\(riga\s+\d+\)$/i, '');
}

export function OfficeDetailsContent({
  id,
  officeName,
  details,
  location,
  onHostMunicipalityNavigate,
}: {
  id: string;
  officeName: string;
  details: OfficeDetails;
  location?: OfficeLocation;
  onHostMunicipalityNavigate?: (municipality: HostMunicipalityReference) => void;
}) {
  return (
    <div
      id={id}
      className="fleet-office-details"
      role="group"
      aria-label={`Orari e contatti di ${officeName}`}
    >
      {officeEvidenceLabel(details.provenance, details.verifiedOn) && (
        <p className="fleet-office-verified">
          {officeEvidenceLabel(details.provenance, details.verifiedOn)}
        </p>
      )}

      {location?.status === 'declared' && location.hostMunicipality && (
        <HostMunicipalityLink
          municipality={location.hostMunicipality}
          onNavigate={onHostMunicipalityNavigate}
        />
      )}

      {!details.openingHours &&
        !details.services?.some((service) => service.openingHours?.length) && (
          <p>Orari da verificare sul sito del Comune.</p>
        )}

      {details.openingHours?.map((group, index) => (
        <section key={`${group.label}-${index}`} className="fleet-office-detail-group">
          <h5>{group.label}</h5>
          {officeEvidenceLabel(group.provenance, group.consultedOn) && (
            <p>{officeEvidenceLabel(group.provenance, group.consultedOn)}</p>
          )}
          {group.reviewNote && (
            <p className="fleet-office-review-note">
              Orario in attesa di riconciliazione: {group.reviewNote.value}{' '}
              {officeEvidenceLabel(group.reviewNote.provenance, group.reviewNote.consultedOn) && (
                <span>
                  {officeEvidenceLabel(group.reviewNote.provenance, group.reviewNote.consultedOn)}{' '}
                  ·{' '}
                </span>
              )}
              <a href={group.reviewNote.sourceUrl}>Fonte alternativa</a>
            </p>
          )}
          <ul>
            {group.schedule.map((schedule, scheduleIndex) => (
              <li key={`${schedule}-${scheduleIndex}`}>{scheduleForDisplay(schedule)}</li>
            ))}
          </ul>
          {group.appointmentRequired && <p>Accesso su appuntamento</p>}
          <div className="fleet-office-detail-links">
            <a href={group.sourceUrl}>Fonte ufficiale</a>
            {group.bookingUrl && <a href={group.bookingUrl}>Prenota un appuntamento</a>}
          </div>
        </section>
      ))}

      {details.access?.map((access, index) => (
        <p key={`${access.sourceUrl}-${index}`}>
          {access.value}{' '}
          {officeEvidenceLabel(access.provenance, access.consultedOn) && (
            <span>{officeEvidenceLabel(access.provenance, access.consultedOn)} · </span>
          )}
          <a href={access.sourceUrl}>Fonte</a>
        </p>
      ))}

      {details.contacts && details.contacts.length > 0 && (
        <OfficeContactsContent contacts={details.contacts} />
      )}
      {details.services?.map((service) => (
        <section key={service.id} className="fleet-office-detail-group">
          <h5>{service.name}</h5>
          {officeEvidenceLabel(service.provenance, service.consultedOn) && (
            <p>{officeEvidenceLabel(service.provenance, service.consultedOn)}</p>
          )}
          {service.openingHours?.map((group, index) => (
            <section key={`${group.label}-${index}`} className="fleet-office-service-hours">
              <h6>{group.label}</h6>
              {officeEvidenceLabel(group.provenance, group.consultedOn) && (
                <p>{officeEvidenceLabel(group.provenance, group.consultedOn)}</p>
              )}
              {group.reviewNote && (
                <p className="fleet-office-review-note">
                  Orario in attesa di riconciliazione: {group.reviewNote.value}{' '}
                  {officeEvidenceLabel(
                    group.reviewNote.provenance,
                    group.reviewNote.consultedOn,
                  ) && (
                    <span>
                      {officeEvidenceLabel(
                        group.reviewNote.provenance,
                        group.reviewNote.consultedOn,
                      )}{' '}
                      ·{' '}
                    </span>
                  )}
                  <a href={group.reviewNote.sourceUrl}>Fonte alternativa</a>
                </p>
              )}
              <ul>
                {group.schedule.map((schedule, scheduleIndex) => (
                  <li key={`${schedule}-${scheduleIndex}`}>{scheduleForDisplay(schedule)}</li>
                ))}
              </ul>
              {group.appointmentRequired && <p>Accesso su appuntamento</p>}
              <div className="fleet-office-detail-links">
                <a href={group.sourceUrl}>Fonte orari</a>
                {group.bookingUrl && <a href={group.bookingUrl}>Prenota un appuntamento</a>}
              </div>
            </section>
          ))}
          {service.contacts && (
            <OfficeContactsContent contacts={service.contacts} title="Recapiti" />
          )}
          {service.access?.map((access, index) => (
            <p key={`${access.sourceUrl}-${index}`}>
              {access.value}{' '}
              {officeEvidenceLabel(access.provenance, access.consultedOn) && (
                <span>{officeEvidenceLabel(access.provenance, access.consultedOn)} · </span>
              )}
              <a href={access.sourceUrl}>Fonte</a>
            </p>
          ))}
          {service.location && (
            <p className="fleet-office-service-location">
              {service.location.status === 'declared' ? (
                <>
                  Sede indicata: {service.location.value}
                  {service.location.hostMunicipality && (
                    <>
                      {' · '}
                      <HostMunicipalityLink
                        municipality={service.location.hostMunicipality}
                        onNavigate={onHostMunicipalityNavigate}
                        inline
                      />
                    </>
                  )}
                </>
              ) : service.location.status === 'not_declared' ? (
                <>La pagina consultata non indica una sede per questo servizio.</>
              ) : (
                <>Sede del servizio da verificare: {service.location.note}</>
              )}{' '}
              {officeEvidenceLabel(service.location.provenance) && (
                <span>{officeEvidenceLabel(service.location.provenance)} · </span>
              )}
              <a href={service.location.sourceUrl}>Fonte della sede</a>
            </p>
          )}
          <div className="fleet-office-detail-links">
            <a href={service.sourceUrl}>Scheda ufficiale del servizio</a>
          </div>
        </section>
      ))}
    </div>
  );
}

function HostMunicipalityLink({
  municipality,
  onNavigate,
  inline = false,
}: {
  municipality: HostMunicipalityReference;
  onNavigate?: (municipality: HostMunicipalityReference) => void;
  inline?: boolean;
}) {
  const officeAnchor = municipality.officeId
    ? `#sede-${encodeURIComponent(municipality.officeId)}`
    : '';
  const label = `Comune di ${municipality.name}`;
  const accessibleName = municipality.officeId
    ? `Mostra la sede sulla mappa del ${label}`
    : `Apri la scheda del ${label}`;
  return (
    <span className={inline ? undefined : 'fleet-office-host-municipality'}>
      {!inline && 'Sede ospitata nel '}
      <Link
        href={`/comuni/${municipality.istatCode}${officeAnchor}`}
        aria-label={accessibleName}
        onClick={() => onNavigate?.(municipality)}
      >
        {label}
      </Link>
    </span>
  );
}

export function OfficeContactsContent({
  contacts,
  title = 'Contatti',
}: {
  contacts: OfficeContact[];
  title?: string;
}) {
  return (
    <section className="fleet-office-detail-group">
      <h5>{title}</h5>
      <ul>
        {contacts.map((contact, index) => (
          <li key={`${contact.type}-${contact.label}-${index}`}>
            <span>{contact.label}: </span>
            <a href={getContactHref(contact)}>{getContactLabel(contact)}</a>
            {' · '}
            <a href={contact.sourceUrl}>Fonte</a>
            {officeEvidenceLabel(contact.provenance, contact.consultedOn) && (
              <span> · {officeEvidenceLabel(contact.provenance, contact.consultedOn)}</span>
            )}
            {contact.qualification && (
              <span className="fleet-feed-detail"> · {contact.qualification}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function officeEvidenceLabel(
  provenance?: OfficeProvenance,
  fallbackDate?: string,
): string | undefined {
  const isAcquired =
    provenance?.level === 'archive_acquired' || provenance?.level === 'official_page_acquired';
  const date = isAcquired
    ? (provenance?.acquiredOn ?? provenance?.date ?? fallbackDate)
    : (provenance?.verifiedOn ?? provenance?.date ?? provenance?.acquiredOn ?? fallbackDate);
  if (!date) return undefined;

  const label =
    provenance?.level === 'archive_acquired'
      ? 'Acquisito da archivio il'
      : provenance?.level === 'official_page_acquired'
        ? 'Acquisito dalla pagina istituzionale il'
        : provenance?.level === 'direct_reconfirmed'
          ? provenance.verificationMethod === 'automatic_exact_comparison'
            ? 'Riconfermato automaticamente il'
            : 'Riconfermato il'
          : provenance?.verificationMethod === 'official_page_via_web'
            ? 'Verificato tramite pagina istituzionale il'
            : 'Verificato il';
  return `${label} ${formatProvenanceDate(date)}`;
}

function getContactHref(contact: OfficeContact) {
  switch (contact.type) {
    case 'phone':
      return phoneContactHref(contact.value, contact.qualification);
    case 'email':
    case 'pec':
      return `mailto:${contact.value}`;
    case 'website':
      return contact.value;
    case 'address':
      return contact.sourceUrl;
  }
}

function phoneContactHref(value: string, qualification?: string) {
  const extension = value.match(
    /(?:;ext=|\b(?:int(?:erno)?|ext(?:ension)?)\.?\s*|[x#]\s*)(\d+)\s*$/i,
  );
  const qualificationExtension = qualification?.match(
    /^\s*(?:int(?:erno)?|ext(?:ension)?)\.?\s*(\d+)\s*$/i,
  );
  const numberText = extension ? value.slice(0, extension.index) : value;
  const number = numberText.replace(/[^\d+#*]/g, '');
  const extensionNumber = extension?.[1] ?? qualificationExtension?.[1];

  return `tel:${number}${extensionNumber ? `;ext=${extensionNumber}` : ''}`;
}

function getContactLabel(contact: OfficeContact) {
  return contact.type === 'website' ? contact.label : contact.value;
}
