export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center text-center">
      <h1 className="text-3xl font-bold text-red-600">
        Unauthorized Access
      </h1>
      <p className="mt-4 text-gray-600">
        You don’t have permission to access this page.
      </p>
    </div>
  );
}
