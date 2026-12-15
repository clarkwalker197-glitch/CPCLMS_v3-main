"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/lib/auth-context";
import api from "@/lib/api";
import { sanitizeNameInput } from "@/lib/name-validation";
import { useDebounce } from "@/lib/useDebounce";
import Sidebar from "@/components/Sidebar";
import HeaderUserActions from "@/components/HeaderUserActions";
import ResponsiveTable from "@/components/ResponsiveTable";
import UserAvatar from "@/components/UserAvatar";
import { BookFormSidePanel } from "@/components/BookFormSidePanel";
import { SuccessNotice } from "@/components/SuccessNotice";
import { useLocalDrafts } from "@/components/LocalDraftControls";
import { useTimedMessage } from "@/lib/useTimedMessage";
import { useToast } from "@/components/ToastProvider";
import { SortHeader, SortSelect, nextSortOrder, type SortOption } from "@/components/SortControls";
import { Dialog, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  Plus,
  Search,
  Trash2,
  Users,
  ChevronLeft,
  ChevronRight,
  Phone,
  Check,
  X,
  Clock3,
  Eye,
  BookOpen,
  CalendarDays,
  DollarSign,
} from "lucide-react";

const PAGE_SIZE = 10;

type AddMemberFormState = {
  firstName: string;
  lastName: string;
  suffix: string;
  email: string;
  libraryId: string;
  password: string;
  confirmPassword: string;
  role: "STUDENT" | "FACULTY" | "LIBRARIAN";
  department: string;
  year: string;
  section: string;
  phone: string;
};

const memberRoleTabs = [
  { value: "STUDENT", label: "Student" },
  { value: "FACULTY", label: "Faculty" },
  { value: "LIBRARIAN", label: "Librarian" },
] as const;

const emptyAddMemberForm: AddMemberFormState = {
  firstName: "",
  lastName: "",
  suffix: "",
  email: "",
  libraryId: "",
  password: "",
  confirmPassword: "",
  role: "STUDENT",
  department: "",
  year: "",
  section: "",
  phone: "",
};

export default function MembersPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [members, setMembers] = useState<any[]>([]);
  const [pendingRegistrations, setPendingRegistrations] = useState<any[]>([]);
  const [pendingRegistrationError, setPendingRegistrationError] = useState("");
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [departments, setDepartments] = useState<Array<{ code: string; name: string }>>([]);
  const [finesMap, setFinesMap] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [sort, setSort] = useState("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [successMsg, setSuccessMsg] = useTimedMessage();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [memberToDelete, setMemberToDelete] = useState<any>(null);
  const [deleteError, setDeleteError] = useState("");
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [memberForm, setMemberForm] = useState<AddMemberFormState>(emptyAddMemberForm);
  const [submittingMember, setSubmittingMember] = useState(false);
  const [memberFormError, setMemberFormError] = useState("");
  const [profileMember, setProfileMember] = useState<any>(null);
  const [memberProfile, setMemberProfile] = useState<any>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");

  useEffect(() => {
    if (successMsg) notify(successMsg, "success");
  }, [successMsg, notify]);

  useEffect(() => {
    if (error.toLowerCase().includes("too many requests") || error.toLowerCase().includes("moving too fast")) {
      notify("Too many requests, try again in a moment.", "error");
    }
  }, [error, notify]);

  const debouncedSearch = useDebounce(search, 300);
  const debouncedStatus = useDebounce(statusFilter, 300);

  const isLibrarian = user?.role === "LIBRARIAN";
  const memberDrafts = useLocalDrafts<
    AddMemberFormState,
    Omit<AddMemberFormState, "password" | "confirmPassword">
  >(
    `cpc.drafts.add-member.${user?.id || "session"}`,
    emptyAddMemberForm,
    memberForm,
    setMemberForm,
    {
      isEmpty: (value) => value.role === "STUDENT" &&
        !Object.entries(value).some(([key, field]) =>
          !["role", "password", "confirmPassword"].includes(key) &&
          typeof field === "string" &&
          field.trim()
        ),
      getLabel: (value, createdAt) =>
        [value.firstName, value.lastName].filter(Boolean).join(" ") ||
        value.libraryId ||
        `New member · ${new Date(createdAt).toLocaleString()}`,
      serialize: (value) => ({
        firstName: value.firstName,
        lastName: value.lastName,
        suffix: value.suffix,
        email: value.email,
        libraryId: value.libraryId,
        role: value.role,
        department: value.department,
        year: value.year,
        section: value.section,
        phone: value.phone,
      }),
      deserialize: (data, initialValue) => ({
        ...initialValue,
        ...data,
        password: "",
        confirmPassword: "",
      }),
    },
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params: Record<string, string> = {
        page: String(currentPage),
        limit: String(PAGE_SIZE),
      };
      if (debouncedSearch) params.search = debouncedSearch;
      if (debouncedStatus) params.isActive = debouncedStatus === "active" ? "true" : "false";
      if (roleFilter) params.role = roleFilter;
      params.sort = sort;
      params.order = sortOrder;

      const [usersRes, statsRes, pendingRes] = await Promise.all([
        api.get<any>("/auth/users?" + new URLSearchParams(params).toString()),
        api.getDashboardStats(),
        api.getPendingStudentRegistrations(),
      ]);

      if (usersRes.success) {
        setMembers((usersRes.data as any[]) || []);
        setTotal(usersRes.meta?.total ?? ((usersRes.data as any[]) || []).length);
      } else if (usersRes.rateLimited) {
        setError("You're moving too fast. Please wait a moment and try again.");
      }

      if (statsRes.success && statsRes.data?.overdueByUser) {
        const map: Record<string, number> = {};
        for (const o of statsRes.data.overdueByUser) {
          map[o.userId] = o.totalFine ?? 0;
        }
        setFinesMap(map);
      }
      if (pendingRes.success) {
        setPendingRegistrations(pendingRes.data || []);
        setPendingRegistrationError("");
      } else {
        setPendingRegistrationError(pendingRes.error || "Failed to load pending student registrations");
      }
    } catch {
      setError("Failed to load members");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, debouncedStatus, roleFilter, currentPage, sort, sortOrder]);

  useEffect(() => {
    if (user && user.role !== "LIBRARIAN") {
      // non-librarians shouldn't manage members
      window.location.href = "/student/dashboard";
      return;
    }
    loadData();
  }, [user, loadData]);

  useEffect(() => {
    api.getDepartments().then((response) => {
      if (response.success && response.data) setDepartments(response.data);
    });
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, debouncedStatus, roleFilter]);

  const handleDelete = (member: any) => {
    if (deletingId) return;
    setDeleteError("");
    setMemberToDelete(member);
  };

  const confirmDeleteMember = async () => {
    if (!memberToDelete || deletingId) return;
    setDeletingId(memberToDelete.id);
    setDeleteError("");
    try {
      const res = await api.delete(`/auth/users/${memberToDelete.id}`);
      if (res.success) {
        setMemberToDelete(null);
        setSuccessMsg("Member deleted successfully");
        loadData();
      } else if (res.rateLimited) {
        const message = "Too many requests, try again in a moment.";
        setDeleteError(message);
        notify(message, "error");
      } else {
        const message = res.error || "Failed to delete member";
        setDeleteError(message);
        notify(message, "error");
      }
    } catch {
      const message = "Failed to delete member";
      setDeleteError(message);
      notify(message, "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handlePendingRegistration = async (id: string, action: "approve" | "reject") => {
    if (pendingActionId) return;
    setPendingActionId(id);
    setPendingRegistrationError("");
    try {
      const response = action === "approve"
        ? await api.approveStudentRegistration(id)
        : await api.rejectStudentRegistration(id);
      if (!response.success) {
        setPendingRegistrationError(response.error || `Failed to ${action} registration`);
        notify(response.error || `Failed to ${action} registration`, "error");
        return;
      }

      setPendingRegistrations((current) => current.filter((registration) => registration.id !== id));
      if (action === "approve") {
        setSuccessMsg("Student registration approved successfully");
        void loadData();
      } else {
        setSuccessMsg("Student registration rejected and removed");
      }
    } catch {
      const message = `Failed to ${action} registration. Please try again.`;
      setPendingRegistrationError(message);
      notify(message, "error");
    } finally {
      setPendingActionId(null);
    }
  };

  const openMemberProfile = async (member: any) => {
    setProfileMember(member);
    setMemberProfile(null);
    setProfileError("");
    setProfileLoading(true);
    try {
      const response = await api.getMemberProfile(member.id);
      if (!response.success || !response.data) {
        setProfileError(response.error || "Failed to load this member's profile.");
        return;
      }
      setMemberProfile(response.data);
    } catch {
      setProfileError("Failed to load this member's profile. Please try again.");
    } finally {
      setProfileLoading(false);
    }
  };

  const closeMemberProfile = () => {
    setProfileMember(null);
    setMemberProfile(null);
    setProfileError("");
  };

  const handleAddMemberChange = (
    field: Exclude<keyof AddMemberFormState, "role">
  ) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = field === "firstName" || field === "lastName"
      ? sanitizeNameInput(event.target.value)
      : field === "libraryId"
        ? memberForm.role === "STUDENT"
          ? event.target.value.replace(/\D/g, "").slice(0, 8)
          : event.target.value.replace(/\D/g, "")
        : field === "email"
          ? event.target.value.slice(0, 50)
          : field === "phone"
            ? event.target.value.replace(/\D/g, "").slice(0, 11)
        : event.target.value;
    setMemberForm((current) => ({
      ...current,
      [field]: value,
    }));
    setMemberFormError("");
  };

  const handleMemberRoleChange = (role: AddMemberFormState["role"]) => {
    setMemberForm((current) => ({ ...current, role, libraryId: "" }));
    setMemberFormError("");
  };

  const resetAddMemberForm = () => {
    memberDrafts.clearActiveDraft();
    setMemberFormError("");
  };

  const handleAddMember = async (event: React.FormEvent) => {
    event.preventDefault();
    setMemberFormError("");

    if (memberForm.password !== memberForm.confirmPassword) {
      setMemberFormError("Passwords do not match.");
      return;
    }

    if (memberForm.password.length < 8) {
      setMemberFormError("Password must be at least 8 characters long.");
      return;
    }

    if ((memberForm.role === "LIBRARIAN" || memberForm.role === "FACULTY") && !memberForm.libraryId.trim()) {
      setMemberFormError(`ID Number is required for ${memberForm.role === "LIBRARIAN" ? "Librarian" : "Faculty"} accounts.`);
      return;
    }

    if (memberForm.role === "STUDENT" && !/^\d{8}$/.test(memberForm.libraryId.trim())) {
      setMemberFormError("Student ID Number must contain exactly 8 digits.");
      return;
    }

    if (memberForm.role !== "STUDENT" && !/^\d+$/.test(memberForm.libraryId.trim())) {
      setMemberFormError("ID Number must contain digits only.");
      return;
    }

    if ((memberForm.role === "STUDENT" || memberForm.role === "FACULTY") && !memberForm.department.trim()) {
      setMemberFormError("Department is required for Student and Faculty accounts.");
      return;
    }

    if (memberForm.role === "STUDENT" && (!memberForm.year || !memberForm.section)) {
      setMemberFormError("Year and Section are required for Student accounts.");
      return;
    }

    setSubmittingMember(true);
    try {
      const payload = {
        firstName: memberForm.firstName.trim(),
        lastName: memberForm.lastName.trim(),
        suffix: memberForm.suffix.trim() || undefined,
        email: memberForm.email.trim().toLowerCase(),
        libraryId: memberForm.libraryId.trim() || undefined,
        password: memberForm.password,
        role: memberForm.role,
        department: memberForm.role !== "LIBRARIAN" && memberForm.department.trim()
          ? memberForm.department.trim()
          : undefined,
        yearSection: memberForm.role === "STUDENT" ? `${memberForm.year}-${memberForm.section}` : undefined,
        phone: memberForm.phone.trim() || undefined,
      };

      const res = await api.post<{ firstName?: string; lastName?: string; suffix?: string | null }>("/auth/admin/users", payload);
      if (res.success) {
        const createdName = [res.data?.firstName || memberForm.firstName, res.data?.lastName || memberForm.lastName, res.data?.suffix || memberForm.suffix.trim()].filter(Boolean).join(" ");
        setSuccessMsg(createdName ? `User created successfully: ${createdName}` : "User created successfully");
        setShowAddMemberModal(false);
        resetAddMemberForm();
        await loadData();
      } else if (res.rateLimited) {
        const message = "Too many requests, try again in a moment.";
        setMemberFormError(message);
        notify(message, "error");
      } else {
        const message = res.error || "Failed to create member.";
        setMemberFormError(message);
        notify(message, "error");
      }
    } catch {
      const message = "Failed to create member. Please try again.";
      setMemberFormError(message);
      notify(message, "error");
    } finally {
      setSubmittingMember(false);
    }
  };

  const getFullName = (m: any) => [m?.firstName, m?.lastName, m?.suffix].filter(Boolean).join(" ") || "—";
  const formatDate = (d?: string) =>
    d ? new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }) : "—";
  const formatPhone = (p?: string) => p || "—";

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const displayedMembers = members;
  const sortOptions: SortOption[] = [
    { sort: "name", order: "asc", label: "Name A–Z" },
    { sort: "name", order: "desc", label: "Name Z–A" },
    { sort: "joinDate", order: "desc", label: "Join date newest" },
    { sort: "joinDate", order: "asc", label: "Join date oldest" },
    { sort: "fines", order: "desc", label: "Fines high–low" },
    { sort: "fines", order: "asc", label: "Fines low–high" },
    { sort: "libraryId", order: "asc", label: "Library ID A–Z" },
    { sort: "libraryId", order: "desc", label: "Library ID Z–A" },
  ];
  const changeSort = (field: string, direction: "asc" | "desc") => {
    setSort(field);
    setSortOrder(direction);
    setCurrentPage(1);
  };

  const getPageNumbers = () => {
    const pages: number[] = [];
    for (let i = 1; i <= totalPages; i++) pages.push(i);
    return pages;
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex">
      <Sidebar />
      <div className="flex-1 min-w-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-[calc(7rem+min(env(safe-area-inset-bottom),2rem))] lg:pb-8">
          <SuccessNotice message={successMsg} />
          {error && (
            <div className="p-4 mb-4 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400">
              {error}
            </div>
          )}

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-bold text-white">Members</h1>
              <p className="text-sm text-zinc-400 mt-1">
                Manage library members ({total} total)
              </p>
            </div>
            <div className="flex max-w-full items-center justify-end gap-2 sm:gap-3">
              {isLibrarian && (
                <button
                  onClick={() => {
                    resetAddMemberForm();
                    setShowAddMemberModal(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-lg shadow-blue-600/30 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Add Member
                </button>
              )}
              <HeaderUserActions />
            </div>
          </div>

          {/* Toolbar */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 mb-6">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search className="w-5 h-5 text-zinc-500" />
                </div>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name or email..."
                  className="w-full pl-10 pr-3 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition appearance-none"
              >
                <option value="" className="bg-zinc-900 text-white">All Status</option>
                <option value="active" className="bg-zinc-900 text-white">Active</option>
                <option value="inactive" className="bg-zinc-900 text-white">Inactive</option>
              </select>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                aria-label="Filter members by role"
                className="px-3 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition appearance-none"
              >
                <option value="" className="bg-zinc-900 text-white">All Roles</option>
                <option value="STUDENT" className="bg-zinc-900 text-white">Student</option>
                <option value="FACULTY" className="bg-zinc-900 text-white">Faculty</option>
                <option value="LIBRARIAN" className="bg-zinc-900 text-white">Librarian</option>
              </select>
            </div>
          </div>

          {(pendingRegistrations.length > 0 || pendingRegistrationError) && (
            <section className="mb-6 overflow-hidden rounded-2xl border border-amber-500/20 bg-zinc-900/70">
              <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-5 py-4">
                <div>
                  <h2 className="font-semibold text-white">Pending Student Registrations</h2>
                  <p className="mt-1 text-sm text-zinc-400">Review requests before student accounts are activated.</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300 ring-1 ring-amber-500/20">
                  <Clock3 className="h-3.5 w-3.5" />
                  {pendingRegistrations.length} pending
                </span>
              </div>
              {pendingRegistrationError && (
                <div role="alert" className="m-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
                  {pendingRegistrationError}
                </div>
              )}
              {pendingRegistrations.length > 0 && (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-zinc-950/50 text-left text-xs uppercase tracking-wide text-zinc-500">
                          <th className="px-5 py-3 font-medium">Name</th>
                          <th className="px-5 py-3 font-medium">ID Number</th>
                          <th className="px-5 py-3 font-medium">Department</th>
                          <th className="px-5 py-3 font-medium">Year &amp; Section</th>
                          <th className="px-5 py-3 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pendingRegistrations.map((registration) => (
                          <tr key={registration.id} className="border-t border-zinc-800/70">
                            <td className="px-5 py-4 font-medium text-zinc-100">
                              {[registration.firstName, registration.lastName].filter(Boolean).join(" ")}
                              <span className="mt-1 block text-xs font-normal text-zinc-500">{registration.email}</span>
                            </td>
                            <td className="px-5 py-4 text-zinc-300">{registration.libraryId}</td>
                            <td className="px-5 py-4 text-zinc-300">{registration.department}</td>
                            <td className="px-5 py-4 text-zinc-300">{registration.yearSection}</td>
                            <td className="px-5 py-4">
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => handlePendingRegistration(registration.id, "approve")}
                                  disabled={pendingActionId !== null}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/15 px-3 py-2 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30 transition hover:bg-emerald-600/25 disabled:cursor-wait disabled:opacity-50"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  {pendingActionId === registration.id ? "Working..." : "Approve"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePendingRegistration(registration.id, "reject")}
                                  disabled={pendingActionId !== null}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600/10 px-3 py-2 text-xs font-semibold text-red-300 ring-1 ring-red-500/30 transition hover:bg-red-600/20 disabled:cursor-wait disabled:opacity-50"
                                >
                                  <X className="h-3.5 w-3.5" />
                                  Reject
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="space-y-3 p-4 md:hidden">
                    {pendingRegistrations.map((registration) => (
                      <article key={registration.id} className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
                        <p className="font-medium text-zinc-100">{[registration.firstName, registration.lastName].filter(Boolean).join(" ")}</p>
                        <p className="mt-1 break-all text-xs text-zinc-500">{registration.email}</p>
                        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                          <div><dt className="text-xs text-zinc-500">ID Number</dt><dd className="mt-1 text-zinc-300">{registration.libraryId}</dd></div>
                          <div><dt className="text-xs text-zinc-500">Department</dt><dd className="mt-1 text-zinc-300">{registration.department}</dd></div>
                          <div><dt className="text-xs text-zinc-500">Year &amp; Section</dt><dd className="mt-1 text-zinc-300">{registration.yearSection}</dd></div>
                        </dl>
                        <div className="mt-4 flex gap-2 border-t border-zinc-800 pt-3">
                          <button
                            type="button"
                            onClick={() => handlePendingRegistration(registration.id, "approve")}
                            disabled={pendingActionId !== null}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600/15 px-3 py-2 text-sm font-semibold text-emerald-300 ring-1 ring-emerald-500/30 disabled:opacity-50"
                          >
                            <Check className="h-4 w-4" />
                            {pendingActionId === registration.id ? "Working..." : "Approve"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePendingRegistration(registration.id, "reject")}
                            disabled={pendingActionId !== null}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-600/10 px-3 py-2 text-sm font-semibold text-red-300 ring-1 ring-red-500/30 disabled:opacity-50"
                          >
                            <X className="h-4 w-4" />
                            Reject
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}

          {/* Loading */}
          {loading && (
            <>
              <div className="hidden md:block rounded-2xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-16 bg-zinc-900 animate-pulse border-b border-zinc-800/40" />
                ))}
              </div>
              <div className="space-y-3 md:hidden" aria-label="Loading members">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-24 rounded-2xl border border-zinc-800 bg-zinc-900/70 animate-pulse" />
                ))}
              </div>
            </>
          )}

          {/* Empty state */}
          {!loading && members.length === 0 && (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 flex flex-col items-center justify-center py-20 text-center">
              <Users className="w-12 h-12 text-zinc-600 mb-4" />
              <p className="text-zinc-300 font-medium">No members found</p>
              <p className="text-sm text-zinc-500 mt-1">
                {search || statusFilter || roleFilter ? "Try adjusting your search or filters" : "Add a member to get started"}
              </p>
            </div>
          )}

          {/* Member profile side panel */}
          <BookFormSidePanel
            open={profileMember !== null}
            onClose={closeMemberProfile}
            ariaLabel="Member profile"
          >
            <DialogHeader className="pr-10">
              <DialogTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-blue-400" />
                Member Profile
              </DialogTitle>
              <DialogDescription>
                Borrowing activity and outstanding fines.
              </DialogDescription>
            </DialogHeader>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain pr-1">
              {profileLoading && (
                <div className="space-y-3" role="status" aria-label="Loading member profile">
                  <div className="h-24 animate-pulse rounded-2xl bg-zinc-900" />
                  <div className="h-28 animate-pulse rounded-2xl bg-zinc-900" />
                  <div className="h-48 animate-pulse rounded-2xl bg-zinc-900" />
                </div>
              )}

              {!profileLoading && profileError && (
                <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
                  {profileError}
                </div>
              )}

              {!profileLoading && memberProfile && (
                <>
                  <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        firstName={memberProfile.member.firstName}
                        lastName={memberProfile.member.lastName}
                        avatar={memberProfile.member.avatar}
                        className="h-12 w-12"
                      />
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-white">
                          {getFullName(memberProfile.member)}
                        </h3>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {memberProfile.member.libraryId} · {memberProfile.member.role}
                        </p>
                      </div>
                    </div>
                    <dl className="mt-4 space-y-3 border-t border-zinc-800 pt-4 text-sm">
                      <div className="flex items-start justify-between gap-4">
                        <dt className="text-zinc-500">Department</dt>
                        <dd className="text-right text-zinc-200">{memberProfile.member.department || "—"}</dd>
                      </div>
                      {memberProfile.member.role === "STUDENT" && (
                        <div className="flex items-start justify-between gap-4">
                          <dt className="text-zinc-500">Year &amp; Section</dt>
                          <dd className="text-right text-zinc-200">{memberProfile.member.yearSection || "—"}</dd>
                        </div>
                      )}
                    </dl>
                  </section>

                  <section className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-blue-500/20 bg-blue-500/10 p-4">
                      <div className="flex items-center gap-2 text-blue-300">
                        <BookOpen className="h-4 w-4" />
                        <span className="text-xs font-medium">Books borrowed</span>
                      </div>
                      <p className="mt-2 text-2xl font-bold text-white">{memberProfile.totalBorrowed}</p>
                    </div>
                    <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4">
                      <div className="flex items-center gap-2 text-amber-300">
                        <DollarSign className="h-4 w-4" />
                        <span className="text-xs font-medium">Outstanding fine</span>
                      </div>
                      <p className="mt-2 text-xl font-bold text-white">
                        ₱{Number(memberProfile.fines.total || 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
                    <div className="mb-3 flex items-center gap-2">
                      <DollarSign className="h-4 w-4 text-amber-400" />
                      <h3 className="text-sm font-semibold text-white">Fine breakdown</h3>
                    </div>
                    <dl className="space-y-2 text-sm">
                      <div className="flex justify-between gap-3">
                        <dt className="text-zinc-400">Overdue fines</dt>
                        <dd className="text-zinc-200">₱{Number(memberProfile.fines.overdue || 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-zinc-400">Other penalties</dt>
                        <dd className="text-zinc-200">₱{Number(memberProfile.fines.otherPenalties || 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })}</dd>
                      </div>
                    </dl>
                  </section>

                  <section>
                    <div className="mb-3 flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-blue-400" />
                      <h3 className="text-sm font-semibold text-white">Recently borrowed</h3>
                    </div>
                    {memberProfile.recentTransactions.length === 0 ? (
                      <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-6 text-center text-sm text-zinc-500">
                        No borrowing history yet.
                      </div>
                    ) : (
                      <ul className="space-y-2">
                        {memberProfile.recentTransactions.map((transaction: any) => (
                          <li key={transaction.id} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
                            <p className="line-clamp-2 text-sm font-medium text-zinc-100">
                              {transaction.book?.title || "Book no longer available"}
                            </p>
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <time className="text-xs text-zinc-500">
                                {formatDate(transaction.borrowDate)}
                              </time>
                              <span className={`rounded-full px-2 py-1 text-[11px] font-medium ${
                                transaction.status === "OVERDUE" || transaction.status === "MISSING"
                                  ? "bg-red-500/10 text-red-300"
                                  : transaction.status === "ACTIVE"
                                    ? "bg-blue-500/10 text-blue-300"
                                    : "bg-zinc-800 text-zinc-300"
                              }`}>
                                {String(transaction.status).toLowerCase().replace(/_/g, " ")}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </>
              )}
            </div>
          </BookFormSidePanel>

          {/* Table */}
          <BookFormSidePanel
            open={showAddMemberModal}
            onClose={() => {
              setShowAddMemberModal(false);
              setMemberFormError("");
            }}
            ariaLabel="Add member"
          >
            <DialogHeader className="pr-10">
              <DialogTitle className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-400" />
                Add Member
              </DialogTitle>
              <DialogDescription>
                Create a new student, faculty, or librarian account. Librarian accounts can only be created by librarians.
              </DialogDescription>
            </DialogHeader>

            {memberFormError && (
              <div className="p-3 mb-4 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400">
                {memberFormError}
              </div>
            )}

            <form onSubmit={handleAddMember} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1">
              <div
                className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-800 bg-zinc-900 p-1"
                role="tablist"
                aria-label="Member role"
              >
                {memberRoleTabs.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    id={`add-member-tab-${value.toLowerCase()}`}
                    aria-selected={memberForm.role === value}
                    aria-controls="add-member-fields"
                    tabIndex={memberForm.role === value ? 0 : -1}
                    onClick={() => handleMemberRoleChange(value)}
                    onKeyDown={(event) => {
                      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                      event.preventDefault();
                      const currentIndex = memberRoleTabs.findIndex((tab) => tab.value === value);
                      const direction = event.key === "ArrowRight" ? 1 : -1;
                      const nextIndex = (currentIndex + direction + memberRoleTabs.length) % memberRoleTabs.length;
                      const nextRole = memberRoleTabs[nextIndex];
                      handleMemberRoleChange(nextRole.value);
                      document.getElementById(`add-member-tab-${nextRole.value.toLowerCase()}`)?.focus();
                    }}
                    className={`rounded-lg px-2 py-2 text-xs font-medium transition-colors sm:text-sm ${
                      memberForm.role === value
                        ? "bg-blue-600 text-white shadow"
                        : "text-zinc-400 hover:bg-zinc-800 hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div
                id="add-member-fields"
                role="tabpanel"
                aria-labelledby={`add-member-tab-${memberForm.role.toLowerCase()}`}
                className="space-y-4"
              >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">First Name *</label>
                  <input
                    required
                    value={memberForm.firstName}
                    onChange={handleAddMemberChange("firstName")}
                    onBlur={(event) => setMemberForm((current) => ({ ...current, firstName: event.target.value.trim() }))}
                    className="w-full px-3 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm"
                    placeholder="First name"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Last Name *</label>
                  <input
                    required
                    value={memberForm.lastName}
                    onChange={handleAddMemberChange("lastName")}
                    onBlur={(event) => setMemberForm((current) => ({ ...current, lastName: event.target.value.trim() }))}
                    className="w-full px-3 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm"
                    placeholder="Last name"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Suffix (optional)</label>
                  <input
                    value={memberForm.suffix}
                    onChange={handleAddMemberChange("suffix")}
                    className="w-full px-3 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm"
                    placeholder="e.g., Jr., III"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-1.5">Email *</label>
                <input
                  type="email"
                  required
                  maxLength={50}
                  value={memberForm.email}
                  onChange={handleAddMemberChange("email")}
                  className="w-full px-3 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm"
                  placeholder="member@example.com"
                />
                <p className="mt-1 text-xs text-zinc-500">max 50 characters</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Phone</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={11}
                    value={memberForm.phone}
                    onChange={handleAddMemberChange("phone")}
                    className="w-full px-3 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm"
                    placeholder="09XXXXXXXXX"
                  />
                  <p className="mt-1 text-xs text-zinc-500">up to 11 digits</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">ID Number *</label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    maxLength={memberForm.role === "STUDENT" ? 8 : undefined}
                    pattern={memberForm.role === "STUDENT" ? "[0-9]{8}" : "[0-9]+"}
                    value={memberForm.libraryId}
                    onChange={handleAddMemberChange("libraryId")}
                    className="w-full px-3 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm"
                    placeholder={memberForm.role === "STUDENT" ? "8-digit ID number" : "ID number"}
                  />
                </div>
              </div>

              {memberForm.role !== "LIBRARIAN" && (
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Department *</label>
                  <select
                    required
                    value={memberForm.department}
                    onChange={handleAddMemberChange("department")}
                    className="w-full px-3 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm"
                  >
                    <option value="">Select Department</option>
                    {departments.map((department) => (
                      <option key={department.code} value={department.code}>
                        {department.name} ({department.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {memberForm.role === "STUDENT" && (
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Year & Section *</label>
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      required
                      aria-label="Year"
                      value={memberForm.year}
                      onChange={handleAddMemberChange("year")}
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Select Year</option>
                      <option value="1">1st Year</option>
                      <option value="2">2nd Year</option>
                      <option value="3">3rd Year</option>
                      <option value="4">4th Year</option>
                    </select>
                    <select
                      required
                      aria-label="Section"
                      value={memberForm.section}
                      onChange={handleAddMemberChange("section")}
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Select Section</option>
                      {Array.from({ length: 26 }, (_, index) => String.fromCharCode(65 + index)).map((section) => (
                        <option key={section} value={section}>{section}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Password *</label>
                  <input
                    type="password"
                    required
                    value={memberForm.password}
                    onChange={handleAddMemberChange("password")}
                    className="w-full px-3 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm"
                    placeholder="At least 8 characters"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Confirm Password *</label>
                  <input
                    type="password"
                    required
                    value={memberForm.confirmPassword}
                    onChange={handleAddMemberChange("confirmPassword")}
                    className="w-full px-3 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm"
                    placeholder="Re-enter password"
                  />
                </div>
              </div>
              </div>

              <div className="flex shrink-0 gap-3 border-t border-zinc-800 pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => {
                    resetAddMemberForm();
                    setShowAddMemberModal(false);
                  }}
                  className="flex-1 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-zinc-200 hover:bg-zinc-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingMember}
                  className="flex-1 rounded-xl bg-blue-600 px-4 py-2 font-medium text-white shadow-lg shadow-blue-600/30 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
                >
                  {submittingMember ? "Creating..." : "Create Member"}
                </button>
              </div>
            </form>
          </BookFormSidePanel>

          <Dialog
            open={Boolean(memberToDelete)}
            onOpenChange={(open) => {
              if (!open && deletingId === null) {
                setMemberToDelete(null);
                setDeleteError("");
              }
            }}
          >
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Trash2 className="h-5 w-5 text-red-400" />
                Delete member?
              </DialogTitle>
              <DialogDescription>This action cannot be undone.</DialogDescription>
            </DialogHeader>
            {memberToDelete && (
              <div className="mb-5 rounded-xl border border-zinc-700 bg-zinc-950/70 p-4">
                <p className="font-medium text-zinc-100">{getFullName(memberToDelete)}</p>
                <p className="mt-1 break-all text-sm text-zinc-400">{memberToDelete.email}</p>
                {memberToDelete.libraryId && <p className="mt-1 text-xs text-zinc-500">ID: {memberToDelete.libraryId}</p>}
              </div>
            )}
            {deleteError && <div role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{deleteError}</div>}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setMemberToDelete(null)}
                disabled={deletingId !== null}
                className="flex-1 rounded-xl border border-zinc-700 px-4 py-2.5 font-medium text-zinc-300 transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteMember}
                disabled={deletingId !== null}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-wait disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {deletingId !== null ? "Deleting..." : "Delete Member"}
              </button>
            </div>
          </Dialog>

          {!loading && members.length > 0 && (
            <>
            <div className="mb-3 flex justify-end">
              <SortSelect options={sortOptions} sort={sort} order={sortOrder} onChange={changeSort} />
            </div>
            <div className="hidden md:block rounded-2xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-zinc-900 text-left text-xs uppercase tracking-wide text-zinc-500">
                      <th className="px-6 py-3 font-medium"><SortHeader field="name" sort={sort} order={sortOrder} onSort={(field) => changeSort(field, nextSortOrder(sort, sortOrder, field))}>Name</SortHeader></th>
                      <th className="px-6 py-3 font-medium hidden md:table-cell">Email</th>
                      <th className="px-6 py-3 font-medium hidden lg:table-cell">Phone</th>
                      <th className="px-6 py-3 font-medium hidden sm:table-cell"><SortHeader field="joinDate" sort={sort} order={sortOrder} onSort={(field) => changeSort(field, nextSortOrder(sort, sortOrder, field))}>Join Date</SortHeader></th>
                      <th className="px-6 py-3 font-medium"><SortHeader field="fines" sort={sort} order={sortOrder} onSort={(field) => changeSort(field, nextSortOrder(sort, sortOrder, field))}>Fines</SortHeader></th>
                      <th className="px-6 py-3 font-medium">Status</th>
                      <th className="px-6 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedMembers.map((m: any) => (
                      <tr key={m.id} className="border-t border-zinc-800/60 hover:bg-zinc-800/40 transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <UserAvatar firstName={m.firstName} lastName={m.lastName} avatar={m.avatar} />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => void openMemberProfile(m)}
                                className="truncate text-left font-medium text-zinc-100 transition-colors hover:text-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                              >
                                {getFullName(m)}
                              </button>
                              <p className="text-xs text-zinc-500">{m.libraryId || "—"}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-zinc-300 hidden md:table-cell">{m.email || "—"}</td>
                        <td className="px-6 py-4 text-zinc-400 hidden lg:table-cell">
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-zinc-600" />
                            {formatPhone(m.phone)}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-zinc-400 hidden sm:table-cell">{formatDate(m.createdAt)}</td>
                        <td className="px-6 py-4">
                          <span className={`font-medium ${finesMap[m.id] > 0 ? "text-amber-400" : "text-zinc-400"}`}>
                            ₱ {(finesMap[m.id] ?? 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
                            m.isActive
                              ? "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30"
                              : "bg-red-500/15 text-red-400 ring-red-500/30"
                          }`}>
                            {m.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => void openMemberProfile(m)}
                              className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-blue-500/10 hover:text-blue-300"
                              aria-label={`View profile for ${getFullName(m)}`}
                              title="View Profile"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(m)}
                              disabled={deletingId !== null}
                              className="p-2 rounded-lg text-zinc-400 hover:bg-red-500/10 hover:text-red-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                              aria-label="Delete"
                            >
                              <Trash2 className={`w-4 h-4 ${deletingId === m.id ? "animate-spin" : ""}`} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <ResponsiveTable desktop={null} mobile={
              displayedMembers.map((m: any) => (
                <article key={m.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4 shadow-lg shadow-black/10">
                  <div className="flex items-center gap-3 border-b border-zinc-800/80 pb-3">
                    <UserAvatar firstName={m.firstName} lastName={m.lastName} avatar={m.avatar} className="h-10 w-10" />
                    <div className="min-w-0"><button type="button" onClick={() => void openMemberProfile(m)} className="truncate text-left font-semibold text-zinc-100 hover:text-blue-300">{getFullName(m)}</button><p className="text-xs text-zinc-500">{m.libraryId || "—"}</p></div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 py-4 text-sm">
                    <div><p className="text-xs text-zinc-500">Email</p><p className="mt-1 break-words text-zinc-300">{m.email || "—"}</p></div>
                    <div><p className="text-xs text-zinc-500">Phone</p><p className="mt-1 break-words text-zinc-300">{formatPhone(m.phone)}</p></div>
                    <div><p className="text-xs text-zinc-500">Join Date</p><p className="mt-1 text-zinc-300">{formatDate(m.createdAt)}</p></div>
                    <div><p className="text-xs text-zinc-500">Fines</p><p className={`mt-1 font-medium ${finesMap[m.id] > 0 ? "text-amber-400" : "text-zinc-400"}`}>₱ {(finesMap[m.id] ?? 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })}</p></div>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-zinc-800/80 pt-3">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${m.isActive ? "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30" : "bg-red-500/15 text-red-400 ring-red-500/30"}`}>{m.isActive ? "Active" : "Inactive"}</span>
                    <div className="flex items-center gap-2">
                      <button onClick={() => void openMemberProfile(m)} className="rounded-lg p-2 text-zinc-400 hover:bg-blue-500/10 hover:text-blue-300" aria-label={`View profile for ${getFullName(m)}`}><Eye className="h-4 w-4" /></button>
                      <button onClick={() => handleDelete(m)} disabled={deletingId !== null} className="rounded-lg p-2 text-zinc-400 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-40" aria-label="Delete"><Trash2 className={`h-4 w-4 ${deletingId === m.id ? "animate-spin" : ""}`} /></button>
                    </div>
                  </div>
                </article>
              ))
            } />
            </>
          )}

          {/* Pagination */}
          {!loading && members.length > 0 && (
            <div className="flex items-center justify-between mt-6">
              <p className="text-sm text-zinc-500">
                Showing{" "}
                <span className="text-zinc-300">
                  {(currentPage - 1) * PAGE_SIZE + 1}–
                  {Math.min(currentPage * PAGE_SIZE, total)}
                </span>{" "}
                of <span className="text-zinc-300">{total}</span> members
              </p>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {getPageNumbers().map((page) => (
                  <button
                    key={page}
                    onClick={() => setCurrentPage(page)}
                    className={`w-9 h-9 rounded-lg text-sm font-medium transition-colors ${
                      page === currentPage
                        ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
                        : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700"
                    }`}
                  >
                    {page}
                  </button>
                ))}
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
