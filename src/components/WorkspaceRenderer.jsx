
import { Component, lazy, Suspense } from "react";
import { hasPermission } from "../config/roles";
import { PRODUCTS } from "../config/products";
import { resolveGuardedSchoolRoute } from "./WorkspaceRouteUtils";
import { TermsAndPolicy } from "./water-factory/TermsAndPolicy";
import { WorkspaceSubscriptionSettings } from "./subscriptions/WorkspaceSubscriptionProvider";
import { WorkspaceBranches } from "./WorkspaceBranches";
import { WaterDepot } from "./water-factory/WaterDepot";
import { getSchoolStateForRole, mergeSchoolRoleUpdate } from "./school/engine.ts";

// Keep workspace dashboards lazy-loaded. The browser loads a dashboard
// only when its workspace/page is actually rendered.
const Dashboard = lazy(() =>
  import("./water-factory/Dashboard").then((module) => ({
    default: module.Dashboard,
  })),
);

const WarehouseModule = lazy(() =>
  import("./water-factory/WarehouseAndPackingModule").then((module) => ({
    default: module.WarehouseModule,
  })),
);

const ProductionModule = lazy(() =>
  import("./water-factory/ProductionModule").then((module) => ({
    default: module.ProductionModule,
  })),
);

const SalesModule = lazy(() =>
  import("./water-factory/SalesModule").then((module) => ({
    default: module.SalesModule,
  })),
);

const ReportsModule = lazy(() =>
  import("./water-factory/ReportsAndDrivers").then((module) => ({
    default: module.ReportsModule,
  })),
);

const AdminManagementModule = lazy(() =>
  import("./water-factory/AdminAndRole").then((module) => ({
    default: module.AdminManagementModule,
  })),
);

const AuditLog = lazy(() =>
  import("./water-factory/AuditLog").then((module) => ({
    default: module.AuditLog,
  })),
);

const OverallGeneralReportView = lazy(() =>
  import("./water-factory/OverallGeneralReportView").then((module) => ({
    default: module.OverallGeneralReportView,
  })),
);

const ElectricalShopDashboard = lazy(() =>
  import("./electrical/dashboard").then((module) => ({
    default: module.ElectricalShopDashboard,
  })),
);

const SupermarketDashboard = lazy(() =>
  import("./supermarket/dashboard").then((module) => ({
    default: module.SupermarketDashboard,
  })),
);

const PharmacyDashboard = lazy(() =>
  import("./pharmacy/dashboard").then((module) => ({
    default: module.PharmacyDashboard,
  })),
);

const SchoolDashboard = lazy(() => import("./school/SchoolDashboard.tsx"));

const ChurchDashboard = lazy(() =>
  import("./church/ChurchDashboard"),
);
const WorkspacePaymentsPage = lazy(() => import("./payout/WorkspacePaymentsPage"));

export function SchoolWorkspaceOutlet(props) {
  const safePage = resolveGuardedSchoolRoute(
    props.activePage,
    props.userRole,
  );

  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm">
          Loading School workspace...
        </div>
      }
    >
      {safePage === "school:payments" ? (
        <WorkspacePaymentsPage
          organizationId={props.organizationId}
          organizationName={props.organizationName}
          productId="school"
          userRole={props.userRole}
        >
          <SchoolDashboard {...props} activePage={safePage} />
        </WorkspacePaymentsPage>
      ) : <SchoolDashboard {...props} activePage={safePage} />}
    </Suspense>
  );
}

class WorkspacePageBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error("Workspace page failed to render:", error);
  }

  render() {
    if (this.state.failed) {
      return (
        <section
          role="alert"
          className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 p-6 text-amber-950 dark:text-amber-100"
        >
          <h1 className="text-lg font-bold">
            This page could not be loaded
          </h1>
          <p className="mt-2 text-sm">
            Your saved company data has not been cleared. Check your
            connection, then reload the app to try again.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-lg bg-[#0B3B45] px-4 py-2 text-sm font-semibold text-white"
          >
            Reload app
          </button>
        </section>
      );
    }

    return this.props.children;
  }
}

export function WorkspaceRenderer({
  activePage,
  session,
  organization,
  churchRoleContext,
  data,
  mutate,
  showToast,
  darkMode,
  toggleDarkMode,
  syncStatus,
  confirmLegacyReplace,
  setConfirmLegacyReplace,
  handlePageChange,
  handleSaveBusinessDetails,
  handleLegacyBackfillComplete,
  handleDownloadPendingTenantCache,
  handleUseCloudAfterLegacyConflict,
}) {
  return (
    <>
      {(syncStatus === "migration_required" ||
        syncStatus === "legacy_conflict") && (
        <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          {syncStatus === "migration_required"
            ? "Legacy company data must be reviewed and imported by the owner before this workspace can be edited. Open Company Settings and use “Import verified legacy records” only after confirming the old document belongs to this company."
            : "This device has pending data from the previous whole-document sync model. It cannot be safely merged automatically. Download a backup, then choose whether to keep the local copy for manual reconciliation or replace it with current cloud data."}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadPendingTenantCache}
              className="rounded-lg border border-amber-700 px-3 py-2 font-semibold"
            >
              Download pending device data
            </button>

            {syncStatus === "legacy_conflict" &&
              (confirmLegacyReplace ? (
                <>
                  <button
                    type="button"
                    onClick={handleUseCloudAfterLegacyConflict}
                    className="rounded-lg bg-amber-800 px-3 py-2 font-semibold text-white"
                  >
                    Confirm replace with cloud data
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmLegacyReplace(false)}
                    className="rounded-lg border border-amber-700 px-3 py-2 font-semibold"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmLegacyReplace(true)}
                  className="rounded-lg border border-amber-700 px-3 py-2 font-semibold"
                >
                  Replace with cloud data
                </button>
              ))}
          </div>
        </div>
      )}

      <WorkspacePageBoundary key={activePage}>
        <Suspense
          fallback={
            <div className="rounded-xl border border-[#DDE3DA] dark:border-[#24363D] bg-white dark:bg-[#132025] p-6 text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
              Loading workspace...
            </div>
          }
        >
          {activePage === "workspace:branches" && organization.productId === PRODUCTS.water.id &&
            (session.role === "owner" || session.role === "manager") && (
              <WaterDepot data={data} mutate={mutate} session={session} showToast={showToast} />
            )}

          {activePage === "workspace:branches" && organization.productId !== PRODUCTS.water.id && session.role === "owner" && (
            <WorkspaceBranches
              data={data}
              mutate={mutate}
              organization={organization}
              showToast={showToast}
            />
          )}

          {activePage === "workspace:payments" &&
            organization.productId !== PRODUCTS.school.id &&
            (session.role === "owner" || session.role === "manager" || organization.productId === PRODUCTS.church.id) && (
              <WorkspacePaymentsPage
                organizationId={organization.id}
                organizationName={organization.name}
                productId={organization.productId}
                userRole={session.role}
              />
            )}

          {activePage === "dashboard" &&
            hasPermission(session.role, "dashboard") && (
              <Dashboard
                data={data}
                mutate={mutate}
                session={session}
                showToast={showToast}
                darkMode={darkMode}
                toggleDarkMode={toggleDarkMode}
              />
            )}

        {activePage === "warehouse" &&
          hasPermission(session.role, "warehouse") && (
            <WarehouseModule
              data={data}
              mutate={mutate}
              session={session}
              showToast={showToast}
              organizationId={organization?.id}
              productId={organization?.productId || "water"}
            />
          )}

          {activePage === "production" &&
            hasPermission(session.role, "production") && (
              <ProductionModule
                data={data}
                mutate={mutate}
                session={session}
                showToast={showToast}
              />
            )}

          {activePage === "sales" &&
            hasPermission(session.role, "sales") && (
              <SalesModule
                data={data}
                mutate={mutate}
                session={session}
                showToast={showToast}
                organizationId={organization?.id}
              />
            )}

          {activePage === "reports" &&
            hasPermission(session.role, "reports") && (
              <ReportsModule
                data={data}
                mutate={mutate}
                session={session}
                showToast={showToast}
              />
            )}

            {activePage === "admin" &&
              session.role === "owner" &&
              hasPermission(session.role, "admin") && (
                <AdminManagementModule
                  data={data}
                  mutate={mutate}
                  session={session}
                  showToast={showToast}
                  organization={organization}
                  syncStatus={syncStatus}
                  onSaveBusinessDetails={handleSaveBusinessDetails}
                  onLegacyBackfillComplete={handleLegacyBackfillComplete}
                  onDownloadPendingTenantCache={handleDownloadPendingTenantCache}
                />
              )}

              {activePage === "audit" &&
                hasPermission(session.role, "audit") && (
                  <AuditLog
                    data={data}
                    mutate={mutate}
                    session={session}
                    showToast={showToast}
                  />
                )}

          {activePage === "overall-report" &&
            session.role === "owner" && (
              <OverallGeneralReportView
                data={data}
                organization={organization}
                session={session}
              />
            )}

          {activePage === "terms" && (
            <TermsAndPolicy companyName={organization.name} />
          )}

          {organization.productId === PRODUCTS.electricalShop.id &&
            (activePage === PRODUCTS.electricalShop.id ||
              activePage.startsWith("electrical:")) && (
              <ElectricalShopDashboard
                data={data}
                mutate={mutate}
                session={session}
                organization={organization}
                syncStatus={syncStatus}
                activeSection={
                  activePage.startsWith("electrical:")
                    ? activePage.replace("electrical:", "")
                    : undefined
                }
                onSectionChange={(section) =>
                  handlePageChange(`electrical:${section}`)
                }
                onSaveBusinessDetails={handleSaveBusinessDetails}
                showToast={showToast}
              />
            )}

          {organization.productId === PRODUCTS.supermarket.id &&
            activePage.startsWith("supermarket:") && (
              <SupermarketDashboard
                data={data}
                mutate={mutate}
                session={session}
                organization={organization}
                branchId={organization.branchId || "main"}
                syncStatus={syncStatus}
                activeSection={activePage.replace("supermarket:", "")}
                onSectionChange={(section) =>
                  handlePageChange(`supermarket:${section}`)
                }
                onSaveBusinessDetails={handleSaveBusinessDetails}
                showToast={showToast}
              />
            )}

          {organization.productId === PRODUCTS.pharmacy.id &&
            activePage.startsWith("pharmacy:") && (
              <PharmacyDashboard
                data={data}
                mutate={mutate}
                session={session}
                organization={organization}
                branchId={organization.branchId || "main"}
                syncStatus={syncStatus}
                activeSection={activePage.replace("pharmacy:", "")}
                onSaveBusinessDetails={handleSaveBusinessDetails}
                showToast={showToast}
              />
            )}

          {organization.productId === PRODUCTS.school?.id &&
            activePage.startsWith("school:") && (
              <SchoolWorkspaceOutlet
                organizationId={organization.id}
                organizationName={organization.name}
                activePage={activePage}
                userRole={session.role}
                currentStudentId={session.studentId || data.school.students.find((student) =>
                  session.role === "student" &&
                  student.portalUsername?.trim().toLowerCase() === session.email?.trim().toLowerCase()
                )?.id}
                actorLabel={session.name || session.email}
                schoolState={getSchoolStateForRole(
                  data.school,
                  session.role,
                  session.studentId || data.school.students.find((student) =>
                    session.role === "student" &&
                    student.portalUsername?.trim().toLowerCase() === session.email?.trim().toLowerCase()
                  )?.id,
                )}
                workspaceBranches={(data.settings?.workspaceBranches || []).filter((branch) => branch?.id && branch.status === "active")}
                onUpdateState={(
                  updater,
                  auditAction = "Updated school records",
                ) =>
                  mutate(
                    (prev) => ({
                      ...prev,
                    school: (() => {
                      const studentId = session.studentId || prev.school.students.find((student) =>
                        session.role === "student" &&
                        student.portalUsername?.trim().toLowerCase() === session.email?.trim().toLowerCase()
                      )?.id;
                      const before = getSchoolStateForRole(prev.school, session.role, studentId);
                      return mergeSchoolRoleUpdate(prev.school, before, updater(before));
                    })(),
                    }),
                    auditAction,
                    organization.name,
                  )
                }
                onNavigate={handlePageChange}
              />
            )}

          {organization.productId === PRODUCTS.church?.id &&
            activePage.startsWith("church:") && (
              <ChurchDashboard
                activePage={activePage}
                session={session}
                organization={organization}
                churchRoleContext={churchRoleContext}
                onNavigate={handlePageChange}
                showToast={(message, type) => {
                  showToast(message, type);
                  if (
                    type &&
                    !["ok", "success"].includes(String(type).toLowerCase())
                  ) {
                    return;
                  }
                  mutate(
                    (prev) => prev,
                    "Church workspace activity",
                    message,
                  );
                }}
              />
            )}

          {((organization.productId === PRODUCTS.water.id &&
            activePage === "admin") ||
            (organization.productId === PRODUCTS.electricalShop.id &&
              activePage === "electrical:settings") ||
            (organization.productId === PRODUCTS.supermarket.id &&
              activePage === "supermarket:settings") ||
            (organization.productId === PRODUCTS.pharmacy.id &&
              activePage === "pharmacy:settings") ||
            (organization.productId === PRODUCTS.school?.id &&
              activePage === "school:settings") ||
            (organization.productId === PRODUCTS.church?.id &&
              activePage === "church:settings")) && (
            <WorkspaceSubscriptionSettings />
          )}
        </Suspense>
      </WorkspacePageBoundary>
    </>
  );
}
