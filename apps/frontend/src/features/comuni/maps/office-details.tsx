import { formatProvenanceDate } from '@/features/comuni/provenance-note';

import type { Office } from './map-data';

type OfficeDetails = NonNullable<Office['details']>;
type OfficeContact = NonNullable<OfficeDetails['contacts']>[number];

export function OfficeDetailsContent({
  id,
  officeName,
  details,
}: {
  id: string;
  officeName: string;
  details: OfficeDetails;
}) {
  return (
    <div
      id={id}
      className="fleet-office-details"
      role="group"
      aria-label={`Orari e contatti di ${officeName}`}
    >
      {details.verifiedOn && (
        <p className="fleet-office-verified">
          Verificato il {formatProvenanceDate(details.verifiedOn)}
        </p>
      )}

      {details.openingHours?.map((group, index) => (
        <section key={`${group.label}-${index}`} className="fleet-office-detail-group">
          <h5>{group.label}</h5>
          <ul>
            {group.schedule.map((schedule, scheduleIndex) => (
              <li key={`${schedule}-${scheduleIndex}`}>{schedule}</li>
            ))}
          </ul>
          {group.appointmentRequired && <p>Accesso su appuntamento</p>}
          <div className="fleet-office-detail-links">
            <a href={group.sourceUrl}>Fonte ufficiale</a>
            {group.bookingUrl && <a href={group.bookingUrl}>Prenota un appuntamento</a>}
          </div>
        </section>
      ))}

      {details.contacts && details.contacts.length > 0 && (
        <section className="fleet-office-detail-group">
          <h5>Contatti</h5>
          <ul>
            {details.contacts.map((contact, index) => (
              <li key={`${contact.type}-${contact.label}-${index}`}>
                <span>{contact.label}: </span>
                <a href={getContactHref(contact)}>{getContactLabel(contact)}</a>
                {' · '}
                <a href={contact.sourceUrl}>Fonte</a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function getContactHref(contact: OfficeContact) {
  switch (contact.type) {
    case 'phone':
      return `tel:${contact.value.replace(/[^\d+#*]/g, '')}`;
    case 'email':
    case 'pec':
      return `mailto:${contact.value}`;
    case 'website':
      return contact.value;
  }
}

function getContactLabel(contact: OfficeContact) {
  return contact.type === 'website' ? contact.label : contact.value;
}
