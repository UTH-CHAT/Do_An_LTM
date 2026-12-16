import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function NotFound() {
  useEffect(() => {
    document.title = 'Không tìm thấy trang | UTH CHAT';
  }, []);

  return (
    <section className="container flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-uth-deep dark:text-uth-line">
        404
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
        Không tìm thấy trang
      </h1>
      <p className="mt-4 max-w-md text-base text-muted-foreground">
        Đường dẫn bạn truy cập không tồn tại hoặc đã được thay đổi. Vui lòng quay lại trang chủ UTH-CHAT.
      </p>
      <div className="mt-8">
        <Button asChild size="lg">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Về trang chủ
          </Link>
        </Button>
      </div>
    </section>
  );
}
