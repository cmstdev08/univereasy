import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { ToastContainer } from '@/components/ui';
import {
  AuthProvider,
  MusicProvider,
  ThemeProvider,
  TimerProvider,
  ToastProvider,
} from '@/contexts';
import { AppRouter } from '@/routes';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MusicProvider>
              <TimerProvider>
                <BrowserRouter>
                  <AppRouter />
                  <ToastContainer />
                </BrowserRouter>
              </TimerProvider>
            </MusicProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
