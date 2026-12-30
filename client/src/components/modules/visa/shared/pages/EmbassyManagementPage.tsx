"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Building2, Loader2, Plus, Pencil, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { getNationalityOptions } from "@/utils/countries";
import {
  createEmbassy,
  listEmbassies,
  updateEmbassy,
  type Embassy,
} from "@/api/embassies";

type FormState = { country: string; name: string; addressLine1: string; addressLine2: string };
const EMPTY: FormState = { country: "", name: "", addressLine1: "", addressLine2: "" };

/**
 * Embassy list maintenance (PP-1373): add, edit, deactivate and map each embassy to a
 * country. Embassies are deactivated, never deleted, so old applications keep their reference.
 */
export default function EmbassyManagementPage() {
  const [embassies, setEmbassies] = useState<Embassy[]>([]);
  const [loading, setLoading] = useState(true);
  const [showInactive, setShowInactive] = useState(false);
  // Same list as Departure Country on the application form, so the spelling always matches
  const countryOptions = useMemo(() => getNationalityOptions(), []);
  const [search, setSearch] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Embassy | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Bumped to reload the list after a change or on Refresh
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listEmbassies({ includeInactive: showInactive })
      .then((list) => {
        if (!cancelled) setEmbassies(list);
      })
      .catch((e: unknown) => {
        if (!cancelled) toast.error(e instanceof Error ? e.message : "Failed to load embassies");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showInactive, reloadTick]);

  // Reload with the spinner
  const reload = () => {
    setLoading(true);
    setReloadTick((n) => n + 1);
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return embassies;
    return embassies.filter((e) =>
      [e.country, e.name, e.addressLine1, e.addressLine2 ?? ""].some((v) => v.toLowerCase().includes(q)),
    );
  }, [embassies, search]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setDialogOpen(true);
  };

  const openEdit = (e: Embassy) => {
    setEditing(e);
    setForm({
      country: e.country,
      name: e.name,
      addressLine1: e.addressLine1,
      addressLine2: e.addressLine2 ?? "",
    });
    setDialogOpen(true);
  };

  const canSave = form.country.trim() && form.name.trim() && form.addressLine1.trim();

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const payload = {
        country: form.country.trim(),
        name: form.name.trim(),
        addressLine1: form.addressLine1.trim(),
        addressLine2: form.addressLine2.trim() || null,
      };
      if (editing) {
        await updateEmbassy(editing.id, payload);
        toast.success("Embassy updated");
      } else {
        await createEmbassy(payload);
        toast.success("Embassy added");
      }
      setDialogOpen(false);
      reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the embassy");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (e: Embassy) => {
    setBusyId(e.id);
    try {
      await updateEmbassy(e.id, { isActive: !e.isActive });
      toast.success(e.isActive ? "Embassy deactivated" : "Embassy activated");
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update the embassy");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 flex items-center gap-2">
            <Building2 className="h-6 w-6 text-indigo-600" />
            Embassies
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Embassies by country. On an Entry Visa application the dropdown lists the active embassies of the
            Departure Country, and the chosen one is printed in the DIE Request Letter.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-1.5">
          <Plus className="h-4 w-4" />
          Add embassy
        </Button>
      </div>

      <Card className="border border-slate-200 shadow-sm rounded-xl overflow-hidden">
        <CardHeader className="bg-slate-50/80 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-4">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search country, name or address"
              className="max-w-xs bg-white"
            />
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <Switch
                checked={showInactive}
                onCheckedChange={(v) => {
                  setLoading(true);
                  setShowInactive(v);
                }}
              />
              Show inactive
            </label>
            <Button variant="outline" size="sm" onClick={reload} className="gap-1.5 ml-auto">
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-12 flex items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
            </div>
          ) : visible.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-600">No embassies found.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Country</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Address</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((e) => (
                  <TableRow key={e.id} className={e.isActive ? "" : "opacity-60"}>
                    <TableCell className="font-medium">{e.country}</TableCell>
                    <TableCell>{e.name}</TableCell>
                    <TableCell className="text-sm text-gray-600">
                      {e.addressLine1}
                      {e.addressLine2 ? <div>{e.addressLine2}</div> : null}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          e.isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-gray-50 text-gray-600 border-gray-200"
                        }
                      >
                        {e.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button variant="outline" size="sm" onClick={() => openEdit(e)} className="gap-1.5 mr-2">
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId === e.id}
                        onClick={() => toggleActive(e)}
                      >
                        {busyId === e.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : e.isActive ? "Deactivate" : "Activate"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg bg-white">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit embassy" : "Add embassy"}</DialogTitle>
            <DialogDescription>
              The country list is the same one used for Departure Country on the application, so the
              embassy always matches.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="emb-country">Country</Label>
              <select
                id="emb-country"
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value })}
                className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">Select country</option>
                {/* An older embassy saved with a spelling that is not in the list stays selectable */}
                {form.country && !countryOptions.some((c) => c.value === form.country) && (
                  <option value={form.country}>{form.country}</option>
                )}
                {countryOptions.map((c) => (
                  <option key={c.code} value={c.value}>
                    {c.value}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emb-name">Name (shown in the dropdown)</Label>
              <Input
                id="emb-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                maxLength={200}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emb-a1">Address line 1 (printed in the letter)</Label>
              <Input
                id="emb-a1"
                value={form.addressLine1}
                onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
                maxLength={300}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emb-a2">Address line 2 (optional)</Label>
              <Input
                id="emb-a2"
                value={form.addressLine2}
                onChange={(e) => setForm({ ...form, addressLine2: e.target.value })}
                maxLength={300}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} disabled={!canSave || saving} className="gap-1.5">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Add embassy"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
