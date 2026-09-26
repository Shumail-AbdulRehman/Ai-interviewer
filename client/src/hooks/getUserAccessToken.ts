import { supabase } from "@/lib/supabase"


export const  getUserAccessToken=async ()=> {

    const {data:{session}}=await supabase.auth.getSession();

    return session?.access_token;
}