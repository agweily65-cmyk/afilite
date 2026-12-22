import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'حدث خطأ غير متوقع' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#f6f8f7]">
          <div className="max-w-md w-full bg-white border border-[#dfe6e3] rounded-xl p-6 text-center space-y-4">
            <h2 className="text-xl font-bold text-[#111c1a]">حدث خطأ أثناء عرض الصفحة</h2>
            <p className="text-sm text-[#4b5d59] leading-relaxed">
              يرجى تحديث الصفحة أو المحاولة مرة أخرى. إذا تكررت المشكلة تأكد من صلاحيات حسابك واتصالك بالإنترنت.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-semibold text-white rounded-lg brand-bg"
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
