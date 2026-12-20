

type Props = {
  organizationName?: string;
  onNavigate?: (section: "roles" | "invitations") => void;
};

export default function ChurchSecuritySettingsSection({
  organizationName,
  onNavigate,
}: Props) {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
          Security & Administration
        </h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage administrative access and review the security
          arrangements for {organizationName || "your Church"}.
        </p>
      </div>

      <div className="rounded-xl border border-blue-200 bg-blue-50 p-5 dark:border-blue-900 dark:bg-blue-950/30">
        <div className="flex items-start gap-3">
          <span className="text-2xl" aria-hidden="true">
            🛡️
          </span>
          <div>
            <h4 className="font-semibold text-blue-900 dark:text-blue-200">
              Church administrative protection
            </h4>
            <p className="mt-2 text-sm leading-6 text-blue-800 dark:text-blue-300">
              Global Church Settings access is reserved for the
              organization owner and an organization-wide General
              Overseer. Other administrators receive access according
              to their assigned Church roles and scopes.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 p-5 dark:border-slate-700">
          <div className="text-2xl" aria-hidden="true">🔐</div>
          <h4 className="mt-3 font-semibold text-slate-900 dark:text-white">
            Roles & Permissions
          </h4>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Review administrative roles, permissions and access scopes.
            A member can hold multiple roles without losing existing
            assignments.
          </p>
          <button
            type="button"
            onClick={() => onNavigate?.("roles")}
            className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Open Roles & Permissions
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 p-5 dark:border-slate-700">
          <div className="text-2xl" aria-hidden="true">✉️</div>
          <h4 className="mt-3 font-semibold text-slate-900 dark:text-white">
            Invitations & Access Requests
          </h4>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Manage administrator invitations, review invitation
            history and handle pending role requests.
          </p>
          <button
            type="button"
            onClick={() => onNavigate?.("invitations")}
            className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Open Invitations
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 p-5 dark:border-slate-700">
        <h4 className="font-semibold text-slate-900 dark:text-white">
          Access protection principles
        </h4>

        <ul className="mt-3 space-y-3 text-sm text-slate-600 dark:text-slate-300">
          <li>
            <span className="font-medium">Organization ownership:</span>{" "}
            The organization owner retains global administrative access.
          </li>
          <li>
            <span className="font-medium">General Overseer:</span>{" "}
            Global access requires an organization-wide assignment.
          </li>
          <li>
            <span className="font-medium">Scoped administrators:</span>{" "}
            Access is limited by assigned branch or ministry permissions.
          </li>
          <li>
            <span className="font-medium">Multiple roles:</span>{" "}
            Permissions from valid role assignments are combined.
          </li>
          <li>
            <span className="font-medium">Database authorization:</span>{" "}
            Sensitive administrative operations remain subject to
            server-side permission checks.
          </li>
        </ul>
      </div>
    </div>
  );
}
