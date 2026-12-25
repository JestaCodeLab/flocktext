import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Users } from 'lucide-react';
import { AdminOrgContactsTab } from '@/components/admin/AdminOrgContactsTab';
import { fetchAdminOrganizationDetail } from '@/api/adminOrganizations';

/** An organization's contacts - read-only, 50 per page, with search. */
export function AdminOrgContactsPage() {
  const { id } = useParams<{ id: string }>();
  const orgId = id!;

  const org = useQuery({
    queryKey: ['admin-org-detail', orgId],
    queryFn: () => fetchAdminOrganizationDetail(orgId),
    enabled: !!orgId,
  });

  return (
    <div>
      <Link
        to={`/admin/organizations/${orgId}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Back to {org.data?.churchName || 'organization'}
      </Link>

      <div className="mb-6 flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Users className="h-5 w-5" />
        </div>
        <div>
          <div className="mb-1 text-[24px] font-bold">Contacts</div>
          <div className="text-sm text-muted-foreground">
            {org.data?.churchName ? `Everyone in ${org.data.churchName}'s contact list.` : "Everyone in this organization's contact list."}
          </div>
        </div>
      </div>

      <AdminOrgContactsTab orgId={orgId} />
    </div>
  );
}
