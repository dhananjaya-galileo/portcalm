export default function FooterNotes() {
  return (
    <div className="pt-6 border-t border-gray-200">
      <div className="flex flex-col md:flex-row items-center justify-between gap-4">
        <p className="text-sm text-gray-500">
          Need help? Contact{" "}
          <span className="text-blue-600 font-medium">HR Support</span> or check
          the <span className="text-blue-600 font-medium">Documentation</span>
        </p>

        <div className="flex items-center gap-4">
          <button className="text-sm text-gray-600 hover:text-gray-900 transition-colors">
            Export Report
          </button>
          <button className="text-sm text-gray-600 hover:text-gray-900 transition-colors">
            Settings
          </button>
        </div>
      </div>
    </div>
  );
}
