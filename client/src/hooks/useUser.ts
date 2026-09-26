import { useQuery } from "@tanstack/react-query";
import { me } from "@/api/user.api";


export const useMe= ()=> {
    return useQuery({
        queryKey:["me"],
        queryFn:me
    });
}