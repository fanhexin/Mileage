using System.Runtime.InteropServices;

namespace ConnectivityConstants;

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct FOpenBikeDataStruct
{
	public string ipAddress;

	public int port;

	public string hostName;

	public void Initialize()
	{
		ipAddress = "";
		port = 0;
		hostName = "";
	}
}
