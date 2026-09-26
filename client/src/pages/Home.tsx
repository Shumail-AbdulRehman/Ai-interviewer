import { usePreInterview } from "@/hooks/useInterview";
import { supabase } from "@/lib/supabase";
import { clearInterviewDraft } from "@/lib/interviewDraft";
import { logout } from "@/store/authSlice";

import {
  Button,
  Card,
  Field,
  Input,
  Stack,
  Spinner,
  Text,
} from "@chakra-ui/react";

import { useForm } from "react-hook-form";
import { useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router-dom";

type CandidateForm = {
  resume: FileList;
};

function Home() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

 
  const {
    mutate: startPreInterview,
    isPending,
    isError,
    error,
  } = usePreInterview();

  
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CandidateForm>();

 
  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout error:", error);
      return;
    }

    clearInterviewDraft();
    dispatch(logout());

    navigate("/login");
  };

  const onSubmit = (formData: CandidateForm) => {
    const resumeFile = formData.resume[0];

    if (!resumeFile) {
      return;
    }

    const data = new FormData();

    data.append("resume", resumeFile);

    startPreInterview(data);
  };

  return (
    <div className="chakra-theme light text-gray-900 relative min-h-screen w-full flex flex-col bg-white">


      {isPending && (
        <div
          className="
            fixed
            inset-0
            z-50
            bg-white/90
            backdrop-blur-sm
            flex
            items-center
            justify-center
          "
        >
          <div className="flex flex-col items-center gap-4">

            <Spinner
              size="xl"
            />

            <Text
              fontSize="lg"
              fontWeight="semibold"
            >
              Preparing your interview...
            </Text>

            <Text
              fontSize="sm"
              color="gray.500"
              textAlign="center"
              maxW="sm"
            >
              Reading your CV. Your microphone starts only when you begin on the next page.
            </Text>

          </div>
        </div>
      )}

     

      <div className="w-full flex justify-end gap-3 p-4">
        <Link className="rounded-md border px-4 py-2 text-sm" to="/profile">Previous interviews</Link>
        <Button onClick={handleLogout} disabled={isPending}>Logout</Button>
      </div>

      {/* --------------------------------
          Main Content
      --------------------------------- */}

      <div className="flex-1 flex items-center justify-center px-4">

        <Card.Root
          maxW="md"
          w="full"
        >

          <form
            onSubmit={handleSubmit(onSubmit)}
          >

            {/* Header */}

            <Card.Header>

              <Card.Title>
                Interview Setup
              </Card.Title>

              <Card.Description>
                Upload your resume to start your
                personalized technical interview. We’ll focus on your projects, implementation choices and skills.
              </Card.Description>

            </Card.Header>


            <Card.Body>

              <Stack gap="5">


                <Field.Root
                  invalid={Boolean(errors.resume)}
                >

                  <Field.Label htmlFor="resume">
                    Upload your CV (PDF, up to 5 MB)
                  </Field.Label>

                  <Input
                    id="resume"
                    aria-describedby="cv-help"
                    type="file"
                    accept=".pdf"
                    disabled={isPending}
                    {...register("resume", {
                      required:
                        "Resume is required",

                      validate: {
                        fileType: (files) => {
                          const file = files?.[0];

                          if (!file) {
                            return "Resume is required";
                          }

                          if (
                            file.type !==
                            "application/pdf"
                          ) {
                            return "Only PDF resumes are allowed";
                          }

                          return true;
                        },

                        fileSize: (files) => {
                          const file = files?.[0];

                          if (!file) {
                            return true;
                          }

                          const maxSize =
                            5 * 1024 * 1024;

                          if (
                            file.size > maxSize
                          ) {
                            return "Resume must be smaller than 5 MB";
                          }

                          return true;
                        },
                      },
                    })}
                  />

                  <Text id="cv-help" fontSize="sm" color="gray.600">Use a PDF with selectable text. Your CV and answers are sent to OpenAI during the interview. Refreshing the page clears your setup.</Text>

                  {errors.resume && (
                    <Field.ErrorText>
                      {errors.resume.message}
                    </Field.ErrorText>
                  )}

                </Field.Root>


                {isError && (
                  <Text
                    color="red.500"
                    fontSize="sm"
                  >
                    {error instanceof Error
                      ? error.message
                      : "Failed to prepare interview. Please try again."}
                  </Text>
                )}

              </Stack>

            </Card.Body>


            <Card.Footer>

              <Button
                type="submit"
                loading={isPending}
                disabled={isPending}
                w="full"
              >
                {isPending
                  ? "Preparing Interview..."
                  : "Start Interview"}
              </Button>

            </Card.Footer>

          </form>

        </Card.Root>

      </div>

    </div>
  );
}

export default Home;
