import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { fetchAdminOrgContacts } from '@/api/adminOrganizations';

const PAGE_SIZE = 50;

const SOURCE_LABEL: Record<string, string> = {
  manual: 'Added manually',
  import: 'Imported',
  self_registration: 'Self-registered',
  api: 'API',
};

/** Read-only, paginated (50 per page) list of an organization's contacts, with name/phone search. */
export function AdminOrgContactsTab({ orgId }: { orgId: string }) {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  // Debounce typing, and go back to page 1 whenever the search changes.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const contacts = useQuery({
    queryKey: ['admin-org-contacts', orgId, page, search],
    queryFn: () => fetchAdminOrgContacts(orgId, { page, pageSize: PAGE_SIZE, search: search || undefined }),
    placeholderData: keepPreviousData,
  });

  const data = contacts.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const invalidOnPage = data?.rows.filter((c) => !c.phoneValid).length ?? 0;

  return (
    <div>
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground">
          {data ? (
            <>
              <span className="font-semibold text-foreground">{data.total.toLocaleString()}</span> contact{data.total === 1 ? '' : 's'}
              {search ? ' match your search' : ''}
              {invalidOnPage > 0 && (
                <span className="ml-2 inline-flex items-center gap-1 text-warning">
                  <TriangleAlert className="h-3.5 w-3.5" /> {invalidOnPage} on this page with a number that needs fixing
                </span>
              )}
            </>
          ) : (
            'Loading contacts…'
          )}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search name or phone…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-secondary hover:bg-secondary">
              <TableHead>Name</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Groups</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Added</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium text-foreground">{c.name}</TableCell>
                <TableCell>
                  <span className={c.phoneValid ? 'text-muted-foreground' : 'text-warning'}>{c.phone}</span>
                  {!c.phoneValid && (
                    <Badge variant="outline" className="ml-2 border-warning/30 bg-warning/10 text-warning">
                      Needs fixing
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="max-w-[240px] truncate text-muted-foreground">{c.groups.length ? c.groups.join(', ') : '—'}</TableCell>
                <TableCell className="text-muted-foreground">{SOURCE_LABEL[c.source] ?? c.source}</TableCell>
                <TableCell className="text-muted-foreground">
                  {new Date(c.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                </TableCell>
              </TableRow>
            ))}
            {data && data.rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
                  {search ? 'No contacts match that search.' : 'This organization has no contacts yet.'}
                </TableCell>
              </TableRow>
            )}
            {contacts.isError && (
              <TableRow>
                <TableCell colSpan={5} className="py-6 text-center text-destructive">
                  Couldn&apos;t load contacts. Try again in a moment.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-between border-t border-border px-3.5 py-2.5">
            <div className="text-xs text-muted-foreground">
              Showing {(page - 1) * data.pageSize + 1}–{Math.min(page * data.pageSize, data.total)} of {data.total.toLocaleString()}
            </div>
            <div className="flex items-center gap-1.5">
              <Button size="icon-sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <div className="px-1 text-xs font-semibold text-muted-foreground">
                Page {page} of {totalPages}
              </div>
              <Button size="icon-sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
