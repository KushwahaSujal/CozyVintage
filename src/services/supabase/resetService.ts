import { supabase } from '../../lib/supabase';

export async function resetUserCloudData(): Promise<void> {
  // Confirm that a user is authenticated.
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    throw new Error(`Authentication check failed: ${authError.message}`);
  }

  if (!user) {
    throw new Error('No authenticated user found.');
  }

  // The database function uses auth.uid() to identify the account.
  const { error } = await supabase.rpc('reset_user_tracking_data');

  if (error) {
    console.error('Cloud reset failed:', error);
    throw new Error(`Could not reset cloud data: ${error.message}`);
  }

  console.log('Cloud tracking data reset successfully.');
}
