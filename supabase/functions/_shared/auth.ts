import { createClient, type SupabaseClient, type User } from 'https://esm.sh/@supabase/supabase-js@2.46.1';
import { AppError } from './errors.ts';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: 'student' | 'teacher' | 'admin';
  is_suspended: boolean;
  mfa_enforced: boolean;
}

export interface AuthContext {
  user: User;
  profile: UserProfile;
  aal: 'aal1' | 'aal2' | string;
  isAal2: boolean;
  supabaseUserClient: SupabaseClient;
  supabaseAdminClient: SupabaseClient;
}

function extractAalFromJwt(token: string): string {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return 'aal1';
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const decoded = atob(padded);
    const payload = JSON.parse(decoded) as { aal?: string };
    return payload.aal ?? 'aal1';
  } catch {
    return 'aal1';
  }
}

export async function requireAuth(req: Request): Promise<AuthContext> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
    throw new AppError(500, 'SERVER_MISCONFIGURED', 'Thiếu cấu hình biến môi trường Supabase trên máy chủ.');
  }

  const authHeader = req.headers.get('authorization') ?? '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    throw new AppError(401, 'UNAUTHORIZED', 'Thiếu mã xác thực phiên đăng nhập.');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError(401, 'UNAUTHORIZED', 'Mã xác thực phiên đăng nhập không hợp lệ.');
  }

  const supabaseUserClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: { Authorization: `Bearer ${token}` },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const supabaseAdminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data: userData, error: userError } = await supabaseUserClient.auth.getUser();
  if (userError || !userData?.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.');
  }

  const { data: profile, error: profileError } = await supabaseAdminClient
    .from('profiles')
    .select('id, email, full_name, role, is_suspended, mfa_enforced')
    .eq('id', userData.user.id)
    .single();

  if (profileError || !profile) {
    throw new AppError(403, 'PROFILE_NOT_FOUND', 'Không tìm thấy hồ sơ người dùng hợp lệ.');
  }

  if (profile.is_suspended) {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Tài khoản của bạn hiện đang bị tạm khóa.');
  }

  const aal = extractAalFromJwt(token);
  const isAal2 = aal === 'aal2';

  if (profile.mfa_enforced && !isAal2) {
    throw new AppError(403, 'MFA_REQUIRED', 'Tài khoản này yêu cầu xác thực 2 bước (MFA/AAL2).');
  }

  return {
    user: userData.user,
    profile: profile as UserProfile,
    aal,
    isAal2,
    supabaseUserClient,
    supabaseAdminClient,
  };
}
