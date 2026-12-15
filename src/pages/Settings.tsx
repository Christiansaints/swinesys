import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Settings as SettingsIcon, Bell, Shield, Building2, Users, Save, CheckCircle, Plus, Edit, Trash2, MoreHorizontal, UserCheck, UserX, KeyRound } from "lucide-react";
import api, { changePassword } from '../services/api';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { Link } from 'react-router-dom';

type Section = "farm" | "notifications" | "staff" | "security";

const emptyForm = {
  full_name: "", email: "", username: "", password: "",
  role: "STAFF", phone_number: "", address: "",
};

export default function Settings() {
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'ADMIN';

  const [activeSection, setActiveSection] = useState<Section>("farm");
  const [saved, setSaved] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [farmName, setFarmName] = useState("SwineSys Integrated Farm");
  const [farmLocation, setFarmLocation] = useState("Brgy. San Isidro, Nueva Ecija");
  const [farmOwner, setFarmOwner] = useState("Admin User");
  const [farmCapacity, setFarmCapacity] = useState("1500");
  const [currency, setCurrency] = useState("PHP");
  const [timezone, setTimezone] = useState("Asia/Manila");
  const [notifFarrow, setNotifFarrow] = useState(true);
  const [notifVaccine, setNotifVaccine] = useState(true);
  const [notifSales, setNotifSales] = useState(false);
  const [notifHealth, setNotifHealth] = useState(true);

  // Staff state
  const [staff, setStaff] = useState<any[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentStaff, setCurrentStaff] = useState<any>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fetchStaff = () => {
    if (!isAdmin) return;
    setStaffLoading(true);
    api.get('/users')
      .then(res => setStaff(res.data))
      .catch(err => toast.error('Failed to load staff: ' + (err.response?.data?.error || err.message)))
      .finally(() => setStaffLoading(false));
  };

  useEffect(() => {
    if (activeSection === 'staff') fetchStaff();
  }, [activeSection]);

  const validateForm = (isEdit = false) => {
    const errors: Record<string, string> = {};
    if (!form.full_name.trim()) errors.full_name = 'Full name is required';
    if (!form.email.trim()) errors.email = 'Email is required';
    if (!form.username.trim()) errors.username = 'Username is required';
    if (!isEdit && !form.password.trim()) errors.password = 'Password is required';
    if (form.password && form.password.length < 6) errors.password = 'Password must be at least 6 characters';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAddStaff = async () => {
    if (!validateForm()) return;
    try {
      await api.post('/users', form);
      toast.success(`${form.full_name} added successfully!`);
      setIsAddOpen(false);
      setForm({ ...emptyForm });
      fetchStaff();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to add staff');
    }
  };

  const handleEditStaff = async () => {
    if (!validateForm(true)) return;
    try {
      const payload: any = { ...form };
      if (!payload.password) delete payload.password; // don't send empty password
      await api.put(`/users/${currentStaff.id}`, payload);
      toast.success(`${form.full_name} updated successfully!`);
      setIsEditOpen(false);
      setCurrentStaff(null);
      fetchStaff();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update staff');
    }
  };

  const handleToggleStatus = async (s: any) => {
    try {
      const res = await api.patch(`/users/${s.id}/toggle-status`);
      toast.success(`${s.full_name} is now ${res.data.account_status === 'ACTIVE' ? 'active' : 'inactive'}`);
      fetchStaff();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to toggle status');
    }
  };

  const handleDeleteStaff = async (s: any) => {
    if (!confirm(`Are you sure you want to permanently delete ${s.full_name}?`)) return;
    try {
      await api.delete(`/users/${s.id}`);
      toast.success(`${s.full_name} deleted`);
      fetchStaff();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to delete staff');
    }
  };

  const openAdd = () => {
    setForm({ ...emptyForm });
    setFormErrors({});
    setIsAddOpen(true);
  };

  const openEdit = (s: any) => {
    setCurrentStaff(s);
    setForm({
      full_name: s.full_name || "",
      email: s.email || "",
      username: s.username || "",
      password: "",
      role: s.role || "STAFF",
      phone_number: s.phone_number || "",
      address: s.address || "",
    });
    setFormErrors({});
    setIsEditOpen(true);
  };

  const handleSave = async () => {
    if (savingSettings) return;
    let payload: Record<string, string | number | boolean>;
    if (activeSection === 'farm') {
      const capacity = Number(farmCapacity);
      if (!/^\d+$/.test(farmCapacity) || !Number.isSafeInteger(capacity) || capacity > 2_147_483_647) {
        toast.error('Enter a valid whole-number pig capacity.');
        return;
      }
      payload = { farmName, farmOwner, farmLocation, farmCapacity: capacity, currency, timezone };
    } else if (activeSection === 'notifications') {
      payload = { notifFarrow, notifVaccine, notifSales, notifHealth };
    } else {
      return;
    }
    setSaved(false);
    setSavingSettings(true);
    try {
      await api.put('/settings', payload);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      // The API client displays the error.
    } finally {
      setSavingSettings(false);
    }
  };

  const handlePasswordChange = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingPassword) return;
    if (passwords.next !== passwords.confirm) {
      toast.error('The new passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword(passwords.current, passwords.next);
      setPasswords({ current: '', next: '', confirm: '' });
      toast.success('Password changed. Sign in with your new password.');
    } catch {
      // The API client displays the error.
    } finally {
      setSavingPassword(false);
    }
  };

  const navItems: { key: Section; label: string; icon: React.ElementType }[] = [
    { key: "farm", label: "Farm Profile", icon: Building2 },
    { key: "notifications", label: "Notifications", icon: Bell },
    { key: "staff", label: "Staff Management", icon: Users },
    { key: "security", label: "Security", icon: Shield },
  ];

  // Load settings from backend on component mount
  useEffect(() => {
    api.get('/settings')
      .then(res => {
        const data = res.data;
        if (data) {
          setFarmName(data.farmName ?? "SwineSys Integrated Farm");
          setFarmOwner(data.farmOwner ?? "Admin User");
          setFarmLocation(data.farmLocation ?? "");
          setFarmCapacity(data.farmCapacity?.toString() ?? "1500");
          setCurrency(data.currency ?? "PHP");
          setTimezone(data.timezone ?? "Asia/Manila");
          setNotifFarrow(data.notifFarrow ?? true);
          setNotifVaccine(data.notifVaccine ?? true);
          setNotifSales(data.notifSales ?? false);
          setNotifHealth(data.notifHealth ?? true);
        }
      })
      .catch(err => {
        console.error('Failed to load settings', err);
        toast.error('Failed to load system settings');
      });
  }, []);


  const renderStaffForm = (isEdit = false) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2">
      {([
        { key: "full_name", label: "Full Name", type: "text", span: 2 },
        { key: "email", label: "Email Address", type: "email", span: 1 },
        { key: "username", label: "Username", type: "text", span: 1 },
        { key: "phone_number", label: "Phone Number", type: "text", span: 1 },
        { key: "address", label: "Address", type: "text", span: 1 },
      ] as { key: string; label: string; type: string; span: number }[]).map(({ key, label, type, span }) => (
        <div key={key} className={span === 2 ? "sm:col-span-2" : ""}>
          <Label className="text-xs font-medium">{label}</Label>
          <Input
            type={type}
            value={(form as any)[key]}
            onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
            className={formErrors[key] ? "border-red-500" : ""}
          />
          {formErrors[key] && <p className="text-xs text-red-500 mt-1">{formErrors[key]}</p>}
        </div>
      ))}
      <div>
        <Label className="text-xs font-medium">Role</Label>
        <Select value={form.role} onValueChange={v => setForm(f => ({ ...f, role: v }))}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="STAFF">Staff</SelectItem>
            <SelectItem value="ADMIN">Admin</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label className="text-xs font-medium">{isEdit ? "New Password (leave blank to keep)" : "Password"}</Label>
        <Input
          type="password"
          placeholder={isEdit ? "••••••••" : ""}
          value={form.password}
          onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
          className={formErrors.password ? "border-red-500" : ""}
        />
        {formErrors.password && <p className="text-xs text-red-500 mt-1">{formErrors.password}</p>}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground">Manage farm configuration, staff, and system preferences</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm text-primary underline">
            {isAdmin && <Link to="/settings/batch-health">Batch health thresholds</Link>}
            <Link to="/privacy">Data privacy notice</Link>
            <a href={import.meta.env.BASE_URL + 'farm-staff-quick-reference.html'}>Farm staff quick reference</a>
          </div>
        </div>
        {saved && (
          <div className="flex items-center gap-2 text-green-600 bg-green-50 border border-green-200 px-4 py-2 rounded-lg text-sm font-medium w-full sm:w-auto">
            <CheckCircle className="h-4 w-4 shrink-0" /> Settings saved
          </div>
        )}
      </div>

      {/* Settings nav — horizontal pills on mobile, sidebar on md+ */}
      <div className="flex gap-1 overflow-x-auto pb-1 md:hidden">
        {navItems.map(item => (
          <button
            key={item.key}
            onClick={() => setActiveSection(item.key)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
              activeSection === item.key
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-[220px_1fr]">
        {/* Desktop sidebar only */}
        <Card className="h-fit hidden md:block">
          <CardContent className="p-3">
            <nav className="flex flex-col gap-1">
              {navItems.map(item => (
                <button
                  key={item.key}
                  onClick={() => setActiveSection(item.key)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-left transition-colors ${
                    activeSection === item.key
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </button>
              ))}
            </nav>
          </CardContent>
        </Card>

        {/* Content */}
        <div className="flex flex-col gap-4">
          {/* Farm Profile */}
          {activeSection === "farm" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" />Farm Profile</CardTitle>
                <CardDescription>Basic information about your farm operation</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div><Label className="text-xs font-medium">Farm Name</Label><Input value={farmName} onChange={e => setFarmName(e.target.value)} /></div>
                  <div><Label className="text-xs font-medium">Farm Owner / Administrator</Label><Input value={farmOwner} onChange={e => setFarmOwner(e.target.value)} /></div>
                  <div className="sm:col-span-2"><Label className="text-xs font-medium">Farm Location / Address</Label><Input value={farmLocation} onChange={e => setFarmLocation(e.target.value)} /></div>
                  <div><Label className="text-xs font-medium">Pig Capacity</Label><Input type="number" value={farmCapacity} onChange={e => setFarmCapacity(e.target.value)} /></div>
                  <div>
                    <Label className="text-xs font-medium">Currency</Label>
                    <Select value={currency} onValueChange={setCurrency}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="PHP">Philippine Peso (₱)</SelectItem><SelectItem value="USD">US Dollar ($)</SelectItem><SelectItem value="EUR">Euro (€)</SelectItem></SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs font-medium">Timezone</Label>
                    <Select value={timezone} onValueChange={setTimezone}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="Asia/Manila">Asia/Manila (PHT)</SelectItem><SelectItem value="UTC">UTC</SelectItem><SelectItem value="US/Eastern">US/Eastern</SelectItem></SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs font-medium">Farm Type</Label>
                    <Select defaultValue="farrow-to-finish">
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="farrow-to-finish">Farrow-to-Finish</SelectItem>
                        <SelectItem value="farrow-to-feeder">Farrow-to-Feeder</SelectItem>
                        <SelectItem value="grow-finish">Grow-Finish</SelectItem>
                        <SelectItem value="breeding-only">Breeding Only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <Button onClick={handleSave} disabled={savingSettings}><Save className="h-4 w-4 mr-2" />Save Changes</Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Notifications */}
          {activeSection === "notifications" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Bell className="h-5 w-5" />Notification Preferences</CardTitle>
                <CardDescription>Control which farm events trigger alerts</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {[
                  { label: "Farrowing Reminders", desc: "Notify 3 days before expected farrow date", value: notifFarrow, set: setNotifFarrow },
                  { label: "Vaccination Schedules", desc: "Notify when a pig group is due for vaccination", value: notifVaccine, set: setNotifVaccine },
                  { label: "Sales & Payment Updates", desc: "Notify on pending and completed payments", value: notifSales, set: setNotifSales },
                  { label: "Health Alerts", desc: "Notify on new illness or treatment records", value: notifHealth, set: setNotifHealth },
                ].map(n => (
                  <div key={n.label} className="flex items-center justify-between py-3 border-b last:border-0">
                    <div>
                      <p className="font-medium text-sm">{n.label}</p>
                      <p className="text-xs text-muted-foreground">{n.desc}</p>
                    </div>
                    <button
                      onClick={() => n.set(!n.value)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${n.value ? "bg-primary" : "bg-muted"}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${n.value ? "translate-x-6" : "translate-x-1"}`} />
                    </button>
                  </div>
                ))}
                <div className="flex justify-end pt-2">
                  <Button onClick={handleSave} disabled={savingSettings}><Save className="h-4 w-4 mr-2" />Save Preferences</Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Staff Management */}
          {activeSection === "staff" && (
            <Card>
              <CardHeader>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" />Staff Management</CardTitle>
                    <CardDescription>
                      {isAdmin ? "Create, edit, and manage farm staff accounts" : "Only admins can manage staff accounts"}
                    </CardDescription>
                  </div>
                  {isAdmin && (
                    <Button size="sm" onClick={openAdd} className="w-full sm:w-auto">
                      <Plus className="h-4 w-4 mr-2" />Add Staff
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {!isAdmin ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Shield className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">Admin Access Required</p>
                    <p className="text-sm">Only administrators can view and manage staff accounts.</p>
                  </div>
                ) : staffLoading ? (
                  <div className="text-center py-8 text-muted-foreground">Loading staff...</div>
                ) : staff.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Users className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p>No staff accounts found.</p>
                    <Button size="sm" className="mt-4" onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Add First Staff</Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {staff.map(s => (
                      <div key={s.id} className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-3 border rounded-lg hover:bg-muted/30 transition-colors gap-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">
                            {s.full_name.split(" ").map((n: string) => n[0]).slice(0, 2).join("")}
                          </div>
                          <div>
                            <p className="font-medium text-sm">{s.full_name}</p>
                            <p className="text-xs text-muted-foreground">{s.email} · @{s.username}</p>
                            {s.phone_number && <p className="text-xs text-muted-foreground">{s.phone_number}</p>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={s.role === 'ADMIN' ? 'default' : 'secondary'} className="text-xs">{s.role}</Badge>
                          <Badge variant={s.account_status === 'ACTIVE' ? 'outline' : 'destructive'} className="text-xs">
                            {s.account_status}
                          </Badge>
                          {s.id !== currentUser?.id && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" className="h-8 w-8 p-0">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => openEdit(s)}>
                                  <Edit className="mr-2 h-4 w-4" />Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleToggleStatus(s)}>
                                  {s.account_status === 'ACTIVE'
                                    ? <><UserX className="mr-2 h-4 w-4" />Deactivate</>
                                    : <><UserCheck className="mr-2 h-4 w-4" />Activate</>}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => handleDeleteStaff(s)} className="text-destructive">
                                  <Trash2 className="mr-2 h-4 w-4" />Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                          {s.id === currentUser?.id && (
                            <Badge variant="outline" className="text-xs text-muted-foreground">You</Badge>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Security */}
          {activeSection === "security" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Shield className="h-5 w-5" />Security Settings</CardTitle>
                <CardDescription>Manage passwords and access control</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-6">
                <form className="grid gap-4" onSubmit={handlePasswordChange}>
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Change Password</h3>
                  <div>
                    <Label htmlFor="current-password" className="text-xs font-medium">Current Password</Label>
                    <Input id="current-password" type="password" autoComplete="current-password" required
                      value={passwords.current} onChange={e => setPasswords(previous => ({ ...previous, current: e.target.value }))} />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="new-password" className="text-xs font-medium">New Password</Label>
                      <Input id="new-password" type="password" autoComplete="new-password" required minLength={6}
                        value={passwords.next} onChange={e => setPasswords(previous => ({ ...previous, next: e.target.value }))} />
                    </div>
                    <div>
                      <Label htmlFor="confirm-password" className="text-xs font-medium">Confirm New Password</Label>
                      <Input id="confirm-password" type="password" autoComplete="new-password" required
                        value={passwords.confirm} onChange={e => setPasswords(previous => ({ ...previous, confirm: e.target.value }))} />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button disabled={savingPassword} type="submit">
                      {savingPassword ? 'Changing Password…' : 'Change Password'}
                    </Button>
                  </div>
                </form>
                <div className="grid gap-3">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Access Control</h3>
                  {[
                    { label: "Role-Based Access Control", desc: "ADMIN: full access · STAFF: read & limited write" },
                    { label: "Session Lifetime", desc: "Sign-in sessions expire after seven days" },
                  ].map(item => (
                    <div key={item.label} className="flex items-center justify-between py-3 border-b last:border-0">
                      <div><p className="font-medium text-sm">{item.label}</p><p className="text-xs text-muted-foreground">{item.desc}</p></div>
                      <Badge variant="secondary" className="text-xs">Active</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Add Staff Dialog */}
      <Dialog open={isAddOpen} onOpenChange={open => { if (!open) setIsAddOpen(false); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Users className="h-5 w-5" />Add New Staff Account</DialogTitle></DialogHeader>
          {renderStaffForm()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
            <Button onClick={handleAddStaff}><Plus className="h-4 w-4 mr-2" />Create Account</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Staff Dialog */}
      <Dialog open={isEditOpen} onOpenChange={open => { if (!open) { setIsEditOpen(false); setCurrentStaff(null); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Edit className="h-5 w-5" />Edit Staff: {currentStaff?.full_name}</DialogTitle></DialogHeader>
          {renderStaffForm(true)}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setIsEditOpen(false); setCurrentStaff(null); }}>Cancel</Button>
            <Button onClick={handleEditStaff}><Save className="h-4 w-4 mr-2" />Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
