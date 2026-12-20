

type Props = {
  organizationId?: string;
  onNavigate: (page: string) => void;
  showToast?: (message: string, type?: string) => void;
};

export default function FinanceDashboard({
  organizationId,
  onNavigate,
}: Props) {
  const sections = [
    {
      title: "Income",
      description: "Record and manage church income.",
      page: "church:income",
    },
    {
      title: "Expenses",
      description: "Record and manage church expenditure.",
      page: "church:expenses",
    },
    {
      title: "Finance Accounts",
      description: "Manage cash, bank and mobile money accounts.",
      page: "church:finance-accounts",
    },
    {
      title: "Account Transfers",
      description: "Transfer funds between church accounts, including foreign currency accounts.",
      page: "church:finance-transfers",
    },
    {
      title: "Finance Settings",
      description: "Configure currencies and financial year.",
      page: "church:finance-settings",
    },
    {
      title: "Financial Reports",
      description: "Review income, expenditure and financial balances.",
      page: "church:financial-reports",
    },
    {
      title: "Categories and Funds",
      description: "Manage income categories, expense categories and designated funds.",
      page: "church:finance-categories",
    },
  ];

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <p className="text-sm text-amber-800">
          A Church organization is required to access Finance.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">
          Church Finance
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          Manage church income, expenditure, financial accounts and reports.
        </p>
      </div>

      <div className="rounded-xl border border-blue-200 bg-blue-50 p-5">
        <h3 className="font-semibold text-blue-900">
          Financial Management
        </h3>

        <p className="mt-2 text-sm text-blue-800">
          Your church financial records are managed separately from
          membership, attendance and statistical reports.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map((section) => (
          <button
            key={section.page}
            type="button"
            onClick={() => onNavigate(section.page)}
            className="rounded-xl border border-gray-200 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow-md"
          >
            <h3 className="font-semibold text-gray-900">
              {section.title}
            </h3>

            <p className="mt-2 text-sm text-gray-500">
              {section.description}
            </p>

            <span className="mt-4 inline-block text-sm font-medium text-blue-600">
              Open section →
            </span>
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <h3 className="font-semibold text-gray-900">
          Financial Record Integrity
        </h3>

        <ul className="mt-3 space-y-2 text-sm text-gray-600">
          <li>• Draft entries can be edited without a reason.</li>
          <li>• Posted entries require a reason for every edit.</li>
          <li>• All edits retain permanent before-and-after audit records.</li>
          <li>• Voided entries remain immutable.</li>
          <li>• Corrections are recorded as linked transactions.</li>
          <li>• Foreign currency transactions retain their historical exchange rates.</li>
        </ul>
      </div>
    </div>
  );
}
