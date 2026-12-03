package com.example.demo.base.service;

import com.example.demo.base.entity.*;
import com.example.demo.base.repository.*;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.Multipart;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.*;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.core.io.ClassPathResource;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class EmailServiceTest {
 DynamicEmailConfigRepository configs;EmailLogRepository logs;EmailService service;ObjectProvider<JavaMailSender> provider;JavaMailSender platform;MimeMessage message;
 @BeforeEach @SuppressWarnings("unchecked") void setup(){
  configs=mock(DynamicEmailConfigRepository.class);logs=mock(EmailLogRepository.class);provider=mock(ObjectProvider.class);platform=mock(JavaMailSender.class);
  message=new MimeMessage(Session.getInstance(new Properties()));when(platform.createMimeMessage()).thenReturn(message);when(provider.getIfAvailable()).thenReturn(platform);
  service=spy(new EmailService(configs,logs,mock(MailTemplateRepository.class),provider));
  ReflectionTestUtils.setField(service,"platformHost","smtp.example.invalid");ReflectionTestUtils.setField(service,"platformUsername","platform@example.invalid");ReflectionTestUtils.setField(service,"platformPassword","local-test-password");
 }
 DynamicEmailConfig companyConfig(long companyId){
  var c=new Company();c.setId(companyId);var config=new DynamicEmailConfig();config.setId(1L);config.setCompany(c);config.setIsActive(true);config.setHost("company.example.invalid");config.setPort(587);config.setUsername("company@example.invalid");config.setPassword("local-company-test-password");config.setFromEmail("hr@company.invalid");return config;
 }
 @Test void noCompanyConfigUsesPlatformSenderForOrdinaryEmail() throws Exception {
  assertTrue(service.hasActiveSmtpConfig(7L));assertTrue(service.sendEmail(7L,"recipient@example.invalid","Subject","<p>Report ready</p>",null));
  verify(platform).send(message);assertEquals("platform@example.invalid",message.getFrom()[0].toString());
  verify(logs,atLeastOnce()).save(argThat(log->log.getStatus()==EmailLog.EmailStatus.SENT));
  verify(configs,never()).findFirstByIsActiveTrueOrderByIdAsc();
 }
 @Test void platformFallbackKeepsExcelAttachmentAndRecipient() throws Exception {
  byte[] bytes={80,75,3,4};assertTrue(service.sendEmailWithAttachment(7L,"recipient@example.invalid","Report","<p>Attached</p>",null,"attendance.xlsx",bytes));
  verify(platform).send(message);message.saveChanges();assertEquals("recipient@example.invalid",message.getAllRecipients()[0].toString());
  Multipart outer=(Multipart)message.getContent();boolean found=false;
  for(int i=0;i<outer.getCount();i++){var part=outer.getBodyPart(i);if("attendance.xlsx".equals(part.getFileName())){assertArrayEquals(bytes,part.getInputStream().readAllBytes());found=true;}}
  assertTrue(found,"Excel attachment must not be lost in the fallback path");
 }
 @Test void validCompanyConfigTakesPriority() throws Exception {
  when(configs.findAllByCompanyId(7L)).thenReturn(List.of(companyConfig(7L)));
  JavaMailSenderImpl company=mock(JavaMailSenderImpl.class);when(company.getJavaMailProperties()).thenReturn(new Properties());when(company.createMimeMessage()).thenReturn(message);doReturn(company).when(service).createCompanySender();
  assertTrue(service.sendEmail(7L,"recipient@example.invalid","Company message","Body",null));verify(company).send(message);verify(platform,never()).send(any(MimeMessage.class));
  assertEquals("hr@company.invalid",message.getFrom()[0].toString());
 }
 @Test void inactiveOrIncompleteCompanyConfigFallsBackToPlatform(){
  var config=companyConfig(7L);config.setIsActive(false);when(configs.findAllByCompanyId(7L)).thenReturn(List.of(config));assertTrue(service.sendEmail(7L,"recipient@example.invalid","Subject","Body",null));verify(platform).send(message);
  config.setIsActive(true);config.setPassword("");assertTrue(service.hasActiveSmtpConfig(7L));
 }
 @Test void activeCompanyConfigAfterAnInactiveRowIsStillUsed(){
  var inactive=companyConfig(7L);inactive.setIsActive(false);var active=companyConfig(7L);active.setId(2L);when(configs.findAllByCompanyId(7L)).thenReturn(List.of(inactive,active));
  ReflectionTestUtils.setField(service,"platformPassword","");assertTrue(service.hasActiveSmtpConfig(7L));
 }
 @Test void neverUsesAnotherCompanySmtp(){
  when(configs.findAllByCompanyId(7L)).thenReturn(List.of(companyConfig(99L)));assertTrue(service.sendEmail(7L,"recipient@example.invalid","Subject","Body",null));verify(platform).send(message);verify(service,never()).createCompanySender();
 }
 @Test void noUsableSenderIsFailureNotFalseSuccess(){
  ReflectionTestUtils.setField(service,"platformPassword","");assertFalse(service.hasActiveSmtpConfig(7L));assertFalse(service.sendEmail(7L,"recipient@example.invalid","Subject","Body",null));
  verify(platform,never()).send(any(MimeMessage.class));verify(logs,atLeastOnce()).save(argThat(log->log.getStatus()==EmailLog.EmailStatus.FAILED&&log.getErrorMessage().contains("No usable")));
 }
 @Test void realTransportErrorIsLoggedFailed(){
  doThrow(new MailSendException("Synthetic failure")).when(platform).send(any(MimeMessage.class));assertFalse(service.sendEmailWithAttachment(7L,"recipient@example.invalid","Subject","Body",null,"report.xlsx",new byte[]{1}));
  verify(logs,atLeastOnce()).save(argThat(log->log.getStatus()==EmailLog.EmailStatus.FAILED));
 }
 @Test void failedCompanySendIsNotRetriedThroughPlatform(){
  when(configs.findAllByCompanyId(7L)).thenReturn(List.of(companyConfig(7L)));var company=mock(JavaMailSenderImpl.class);when(company.getJavaMailProperties()).thenReturn(new Properties());when(company.createMimeMessage()).thenReturn(message);doReturn(company).when(service).createCompanySender();doThrow(new MailSendException("Synthetic company failure")).when(company).send(any(MimeMessage.class));
  assertFalse(service.sendEmail(7L,"recipient@example.invalid","Subject","Body",null));verify(platform,never()).send(any(MimeMessage.class));
 }
 @Test void missingPlatformSenderDoesNotReportReady(){when(provider.getIfAvailable()).thenReturn(null);assertFalse(service.hasActiveSmtpConfig(null));}
 @Test void platformFallbackCompletesLocalSmtpDeliveryWithAttachment() throws Exception {
  // Loopback-only SMTP fixture: no real recipient or external network is involved.
  try(var server=new java.net.ServerSocket(0,1,java.net.InetAddress.getByName("127.0.0.1"))){
   server.setSoTimeout(10000);var executor=java.util.concurrent.Executors.newSingleThreadExecutor();
   try {
    var captured=executor.submit(()->{try(var socket=server.accept()){
     socket.setSoTimeout(10000);var reader=new java.io.BufferedReader(new java.io.InputStreamReader(socket.getInputStream(),java.nio.charset.StandardCharsets.US_ASCII));
     var writer=new java.io.PrintWriter(new java.io.OutputStreamWriter(socket.getOutputStream(),java.nio.charset.StandardCharsets.US_ASCII));
     writer.print("220 localhost test SMTP\r\n");writer.flush();var body=new StringBuilder();String command;
     while((command=reader.readLine())!=null){
      if(command.equals("DATA")){writer.print("354 End with dot\r\n");writer.flush();String line;while((line=reader.readLine())!=null&&!line.equals("."))body.append(line.startsWith("..")?line.substring(1):line).append("\r\n");writer.print("250 Accepted\r\n");}
      else if(command.equals("QUIT")){writer.print("221 Bye\r\n");writer.flush();break;}
      else writer.print("250 OK\r\n");writer.flush();
     }
     return body.toString();
    }});
    var sender=new JavaMailSenderImpl();sender.setHost("127.0.0.1");sender.setPort(server.getLocalPort());sender.getJavaMailProperties().put("mail.smtp.auth","false");sender.getJavaMailProperties().put("mail.smtp.timeout","5000");sender.getJavaMailProperties().put("mail.smtp.connectiontimeout","5000");
    when(provider.getIfAvailable()).thenReturn(sender);
    byte[] bytes={80,75,3,4};assertTrue(service.sendEmailWithAttachment(7L,"local-recipient@example.invalid","Attendance test","<p>Attached</p>",null,"attendance.xlsx",bytes));
    String received=captured.get(10,java.util.concurrent.TimeUnit.SECONDS);
    var delivered=new MimeMessage(Session.getInstance(new Properties()),new java.io.ByteArrayInputStream(received.getBytes(java.nio.charset.StandardCharsets.US_ASCII)));
    assertEquals("Attendance test",delivered.getSubject());assertEquals("platform@example.invalid",delivered.getFrom()[0].toString());
    var mixed=(Multipart)delivered.getContent();boolean found=false;for(int i=0;i<mixed.getCount();i++){var part=mixed.getBodyPart(i);if("attendance.xlsx".equals(part.getFileName())){found=true;assertArrayEquals(bytes,part.getInputStream().readAllBytes());}}assertTrue(found);
   } finally {executor.shutdownNow();}
  }
 }
 @Test void deployedMailEnvironmentNamesAndSmtpOverridesResolve() throws Exception {
  var props=new Properties();try(var input=new ClassPathResource("application.properties").getInputStream()){props.load(input);}
  var env=new MockEnvironment().withProperty("MAIL_HOST","mail.example.invalid").withProperty("MAIL_PORT","2525").withProperty("MAIL_USERNAME","platform@example.invalid").withProperty("MAIL_PASSWORD","test-only");
  assertEquals("platform@example.invalid",env.resolveRequiredPlaceholders(props.getProperty("spring.mail.username")));assertEquals("test-only",env.resolveRequiredPlaceholders(props.getProperty("spring.mail.password")));assertEquals("2525",env.resolveRequiredPlaceholders(props.getProperty("spring.mail.port")));
  env.withProperty("SMTP_USERNAME","override@example.invalid");assertEquals("override@example.invalid",env.resolveRequiredPlaceholders(props.getProperty("spring.mail.username")));
 }
}
